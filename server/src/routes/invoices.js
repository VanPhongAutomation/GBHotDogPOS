const express = require('express');
const { pool } = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { adjustStock } = require('./inventory');
const { resolveBankSettingForBooth } = require('./payments');
const { generateVietQrImage, sanitizeAscii } = require('../utils/vietqr');

const router = express.Router();

function makeInvoiceCode(seqId) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `HD-${y}${m}${d}-${String(seqId).padStart(4, '0')}${rand.slice(0, 1)}`;
}

async function applyInvoiceStockEffect(conn, invoiceId, boothId, items, userId, mode) {
  // mode = 'deduct' | 'restore'
  const menuIds = [...new Set(items.map((it) => it.menu_item_id).filter(Boolean))];
  if (!menuIds.length) return;

  const [recipes] = await conn.query(
    `SELECT menu_item_id, ingredient_id, quantity_required
     FROM menu_item_recipes
     WHERE menu_item_id IN (?)`,
    [menuIds]
  );
  if (!recipes.length) return;

  const recipeByMenu = new Map();
  for (const r of recipes) {
    if (!recipeByMenu.has(r.menu_item_id)) recipeByMenu.set(r.menu_item_id, []);
    recipeByMenu.get(r.menu_item_id).push(r);
  }

  const totalsByIng = new Map();
  for (const it of items) {
    const recs = recipeByMenu.get(it.menu_item_id) || [];
    for (const r of recs) {
      const amt = Number(r.quantity_required) * Number(it.quantity);
      totalsByIng.set(r.ingredient_id, (totalsByIng.get(r.ingredient_id) || 0) + amt);
    }
  }

  for (const [ingId, qty] of totalsByIng.entries()) {
    const delta = mode === 'deduct' ? -qty : qty;
    const txType = mode === 'deduct' ? 'sale_deduct' : 'cancel_restore';
    const dir = mode === 'deduct' ? 'out' : 'in';
    const note = mode === 'deduct' ? `Trừ nguyên liệu theo hoá đơn #${invoiceId}` : `Hoàn nguyên liệu do huỷ hoá đơn #${invoiceId}`;

    const bal = await adjustStock(conn, ingId, boothId, delta);
    await conn.query(
      `INSERT INTO stock_transactions
        (ingredient_id, booth_id, transaction_type, direction, quantity, balance_after, performed_by, related_invoice_id, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ingId, boothId, txType, dir, qty, bal, userId, invoiceId, note]
    );
  }
}

router.get('/', authenticate, async (req, res) => {
  try {
    const { booth_id, status, staff_id, shift_id, from, to, search, limit } = req.query;
    const conds = [];
    const params = [];

    if (req.user.role !== 'admin') {
      if (!req.user.booth_id) return res.json({ invoices: [] });
      conds.push('i.booth_id = ?');
      params.push(req.user.booth_id);
    } else if (booth_id) {
      conds.push('i.booth_id = ?');
      params.push(Number(booth_id));
    }

    if (status && ['unpaid', 'paid', 'cancelled'].includes(status)) {
      conds.push('i.status = ?');
      params.push(status);
    }
    if (staff_id) {
      conds.push('i.staff_id = ?');
      params.push(Number(staff_id));
    }
    if (shift_id) {
      conds.push('i.shift_id = ?');
      params.push(Number(shift_id));
    }
    if (from) {
      conds.push('DATE(i.created_at) >= ?');
      params.push(from);
    }
    if (to) {
      conds.push('DATE(i.created_at) <= ?');
      params.push(to);
    }
    if (search) {
      conds.push('(i.invoice_code LIKE ? OR u.full_name LIKE ? OR i.note LIKE ?)');
      const pat = `%${search.trim()}%`;
      params.push(pat, pat, pat);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const maxRows = Math.min(Number(limit || 150), 500);

    const [invoices] = await pool.query(
      `SELECT i.*, b.name AS booth_name, b.address AS booth_address,
              u.full_name AS staff_name, u.username AS staff_username,
              upd.full_name AS status_updated_by_name,
              s.shift_name, s.shift_date
       FROM invoices i
       JOIN booths b ON b.id = i.booth_id
       JOIN users u ON u.id = i.staff_id
       LEFT JOIN users upd ON upd.id = i.status_updated_by
       LEFT JOIN shifts s ON s.id = i.shift_id
       ${whereSql}
       ORDER BY i.created_at DESC, i.id DESC
       LIMIT ?`,
      [...params, maxRows]
    );

    if (!invoices.length) return res.json({ invoices: [] });

    const invIds = invoices.map((x) => x.id);
    const [items] = await pool.query(
      `SELECT * FROM invoice_items WHERE invoice_id IN (?) ORDER BY id ASC`,
      [invIds]
    );

    const itemsMap = new Map();
    for (const it of items) {
      if (!itemsMap.has(it.invoice_id)) itemsMap.set(it.invoice_id, []);
      itemsMap.get(it.invoice_id).push({
        ...it,
        unit_price: Number(it.unit_price),
        quantity: Number(it.quantity),
        subtotal: Number(it.subtotal),
      });
    }

    res.json({
      invoices: invoices.map((inv) => ({
        ...inv,
        total_amount: Number(inv.total_amount),
        items: itemsMap.get(inv.id) || [],
      })),
    });
  } catch (err) {
    console.error('[INVOICES] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách hoá đơn.' });
  }
});

// Create retail invoice (once created, it can NEVER be deleted)
router.post('/', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { booth_id, shift_id, items, status, payment_method, note } = req.body || {};

    const targetBoothId = req.user.role === 'admin' ? Number(booth_id) : req.user.booth_id;
    if (!targetBoothId) {
      return res.status(400).json({ error: 'Vui lòng chọn quầy bán hàng.' });
    }
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Hoá đơn phải có ít nhất 1 món.' });
    }

    const menuIds = items.map((i) => Number(i.menu_item_id));
    const [menuRows] = await conn.query(
      `SELECT id, name, price FROM menu_items WHERE id IN (?) AND is_deleted = 0`,
      [menuIds]
    );
    const menuMap = new Map(menuRows.map((m) => [m.id, m]));

    const preparedItems = [];
    let totalAmount = 0;

    for (const reqItem of items) {
      const m = menuMap.get(Number(reqItem.menu_item_id));
      const qty = Math.floor(Number(reqItem.quantity));
      if (!m || !Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Món ăn hoặc số lượng không hợp lệ.' });
      }
      const unitPrice = Number(m.price);
      const subtotal = unitPrice * qty;
      totalAmount += subtotal;
      preparedItems.push({
        menu_item_id: m.id,
        item_name: m.name,
        unit_price: unitPrice,
        quantity: qty,
        subtotal,
      });
    }

    const initialStatus = status === 'paid' ? 'paid' : 'unpaid';
    const payMethod = payment_method === 'transfer' ? 'transfer' : 'cash';

    // Auto-resolve shift if not specified: find latest open shift of that booth today
    let resolvedShiftId = shift_id ? Number(shift_id) : null;
    if (!resolvedShiftId) {
      const [openShifts] = await conn.query(
        `SELECT id FROM shifts WHERE booth_id = ? AND shift_date = CURDATE() AND status = 'open' ORDER BY id DESC LIMIT 1`,
        [targetBoothId]
      );
      if (openShifts.length) resolvedShiftId = openShifts[0].id;
    }

    await conn.beginTransaction();

    const tempCode = `TMP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const [ins] = await conn.query(
      `INSERT INTO invoices (invoice_code, booth_id, shift_id, staff_id, total_amount, status, payment_method, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [tempCode, targetBoothId, resolvedShiftId, req.user.id, totalAmount, initialStatus, payMethod, note ? note.trim() : null]
    );

    const invoiceId = ins.insertId;
    const finalCode = makeInvoiceCode(invoiceId);
    await conn.query('UPDATE invoices SET invoice_code = ? WHERE id = ?', [finalCode, invoiceId]);

    for (const pi of preparedItems) {
      await conn.query(
        `INSERT INTO invoice_items (invoice_id, menu_item_id, item_name, unit_price, quantity, subtotal)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [invoiceId, pi.menu_item_id, pi.item_name, pi.unit_price, pi.quantity, pi.subtotal]
      );
    }

    // Deduct booth ingredients according to menu recipes
    await applyInvoiceStockEffect(conn, invoiceId, targetBoothId, preparedItems, req.user.id, 'deduct');

    await conn.commit();

    const [[created]] = await pool.query(
      `SELECT i.*, b.name AS booth_name, b.address AS booth_address,
              u.full_name AS staff_name, s.shift_name, s.shift_date
       FROM invoices i
       JOIN booths b ON b.id = i.booth_id
       JOIN users u ON u.id = i.staff_id
       LEFT JOIN shifts s ON s.id = i.shift_id
       WHERE i.id = ?`,
      [invoiceId]
    );

    res.status(201).json({
      message: 'Xuất hoá đơn thành công!',
      invoice: {
        ...created,
        total_amount: Number(created.total_amount),
        items: preparedItems,
      },
    });
  } catch (err) {
    await conn.rollback();
    console.error('[INVOICES] Create error:', err);
    res.status(500).json({ error: 'Không thể xuất hoá đơn.' });
  } finally {
    conn.release();
  }
});

// Change invoice status ONLY (unpaid | paid | cancelled). Invoices are NEVER deleted.
router.patch('/:id/status', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const { status, cancel_reason, payment_method } = req.body || {};

    if (!['unpaid', 'paid', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Trạng thái hoá đơn không hợp lệ (chỉ chấp nhận: chưa thanh toán, đã thanh toán, đã huỷ).' });
    }

    const [rows] = await conn.query('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!rows.length) {
      return res.status(404).json({ error: 'Không tìm thấy hoá đơn.' });
    }

    const inv = rows[0];

    if (req.user.role !== 'admin' && inv.booth_id !== req.user.booth_id) {
      return res.status(403).json({ error: 'Bạn không có quyền cập nhật hoá đơn của quầy khác.' });
    }

    // Staff rules: can mark unpaid -> paid, or set to cancelled; cannot un-cancel a cancelled invoice
    if (req.user.role === 'staff') {
      if (inv.status === 'cancelled' && status !== 'cancelled') {
        return res.status(403).json({ error: 'Nhân viên không thể khôi phục hoá đơn đã huỷ. Vui lòng báo Quản lý hoặc Admin.' });
      }
      if (inv.status === 'paid' && status === 'unpaid') {
        return res.status(403).json({ error: 'Nhân viên chỉ có thể chuyển hoá đơn sang trạng thái Đã huỷ nếu xuất sai.' });
      }
    }

    const [invItems] = await conn.query('SELECT * FROM invoice_items WHERE invoice_id = ?', [id]);

    await conn.beginTransaction();

    const nextPayMethod =
      payment_method === 'cash' || payment_method === 'transfer' ? payment_method : inv.payment_method;

    await conn.query(
      `UPDATE invoices
       SET status = ?, payment_method = ?, cancel_reason = ?, status_updated_by = ?, status_updated_at = NOW()
       WHERE id = ?`,
      [
        status,
        nextPayMethod,
        status === 'cancelled' ? (cancel_reason ? cancel_reason.trim() : inv.cancel_reason || 'Huỷ hoá đơn') : null,
        req.user.id,
        id,
      ]
    );

    // Restore stock if cancelling a non-cancelled invoice; re-deduct if uncancelling
    if (inv.status !== 'cancelled' && status === 'cancelled') {
      await applyInvoiceStockEffect(conn, id, inv.booth_id, invItems, req.user.id, 'restore');

      // Notify all active Admins + Managers of this booth when an order is cancelled
      const [recipients] = await conn.query(
        `SELECT id FROM users
         WHERE is_active = 1
           AND id <> ?
           AND (role = 'admin' OR (role = 'manager' AND booth_id = ?))`,
        [req.user.id, inv.booth_id]
      );

      if (recipients.length) {
        const [[boothRow]] = await conn.query('SELECT name FROM booths WHERE id = ?', [inv.booth_id]);
        const boothName = boothRow?.name || `Quầy #${inv.booth_id}`;
        const formattedTotal = `${Math.round(Number(inv.total_amount)).toLocaleString('vi-VN')}đ`;
        const finalReason = cancel_reason ? cancel_reason.trim() : inv.cancel_reason || 'Huỷ hoá đơn';
        const actorRoleText =
          req.user.role === 'staff'
            ? 'Nhân viên'
            : req.user.role === 'manager'
            ? 'Quản lý'
            : 'Admin';
        const title = `Huỷ hoá đơn ${inv.invoice_code} (${formattedTotal})`;
        const message = `${actorRoleText} ${req.user.full_name} tại ${boothName} đã huỷ hoá đơn ${inv.invoice_code} trị giá ${formattedTotal}. Lý do: ${finalReason}`;

        for (const rec of recipients) {
          await conn.query(
            `INSERT INTO notifications
              (recipient_user_id, type, title, message, invoice_id, booth_id, actor_user_id)
             VALUES (?, 'invoice_cancelled', ?, ?, ?, ?, ?)`,
            [rec.id, title, message, id, inv.booth_id, req.user.id]
          );
        }
      }
    } else if (inv.status === 'cancelled' && status !== 'cancelled') {
      await applyInvoiceStockEffect(conn, id, inv.booth_id, invItems, req.user.id, 'deduct');
    }

    await conn.commit();
    res.json({ message: 'Đã cập nhật trạng thái hoá đơn.' });
  } catch (err) {
    await conn.rollback();
    console.error('[INVOICES] Status update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái hoá đơn.' });
  } finally {
    conn.release();
  }
});

// Generate VietQR payment code for a specific invoice (bank account + exact invoice amount + invoice code)
router.get('/:id/qr', authenticate, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT id, invoice_code, booth_id, total_amount, status FROM invoices WHERE id = ?`,
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Không tìm thấy hoá đơn.' });
    }
    const inv = rows[0];
    if (req.user.role !== 'admin' && inv.booth_id !== req.user.booth_id) {
      return res.status(403).json({ error: 'Bạn không có quyền xem QR của hoá đơn quầy khác.' });
    }

    const bankCfg = await resolveBankSettingForBooth(inv.booth_id);
    if (!bankCfg) {
      return res.json({
        configured: false,
        invoice_code: inv.invoice_code,
        amount: Number(inv.total_amount),
      });
    }

    const compactCode = String(inv.invoice_code).replace(/[^a-zA-Z0-9]/g, '');
    const transferContent = sanitizeAscii(`${bankCfg.transfer_prefix} ${compactCode}`, 50);
    const amount = Math.round(Number(inv.total_amount));

    const { payload, dataUrl } = await generateVietQrImage({
      bankBin: bankCfg.bank_bin,
      accountNumber: bankCfg.account_number,
      amount,
      description: transferContent,
    });

    res.json({
      configured: true,
      invoice_id: inv.id,
      invoice_code: inv.invoice_code,
      status: inv.status,
      amount,
      bank_bin: bankCfg.bank_bin,
      bank_short_name: bankCfg.bank_short_name,
      account_number: bankCfg.account_number,
      account_name: bankCfg.account_name,
      transfer_content: transferContent,
      qr_payload: payload,
      qr_data_url: dataUrl,
    });
  } catch (err) {
    console.error('[INVOICES] Generate QR error:', err);
    res.status(500).json({ error: 'Không thể tạo mã QR thanh toán cho hoá đơn.' });
  }
});

// Explicitly block DELETE on invoices
router.delete('/:id', authenticate, (_req, res) => {
  return res.status(405).json({
    error: 'Hoá đơn đã xuất không thể xoá khỏi cơ sở dữ liệu. Chỉ có thể chuyển sang trạng thái "Đã huỷ".',
  });
});

module.exports = router;
