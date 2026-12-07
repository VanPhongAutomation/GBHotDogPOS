const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

async function adjustStock(conn, ingredientId, boothId, delta) {
  const locationKey = boothId ? `booth_${boothId}` : 'central';
  await conn.query(
    `INSERT INTO inventory_stocks (ingredient_id, booth_id, location_key, quantity)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
    [ingredientId, boothId || null, locationKey, delta]
  );
  const [rows] = await conn.query(
    `SELECT quantity FROM inventory_stocks WHERE ingredient_id = ? AND location_key = ?`,
    [ingredientId, locationKey]
  );
  return Number(rows[0]?.quantity || 0);
}

router.get('/ingredients', authenticate, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, unit, min_stock_central, min_stock_booth, is_active
       FROM ingredients
       WHERE is_active = 1
       ORDER BY id ASC`
    );
    res.json({
      ingredients: rows.map((r) => ({
        ...r,
        min_stock_central: Number(r.min_stock_central),
        min_stock_booth: Number(r.min_stock_booth),
      })),
    });
  } catch (err) {
    console.error('[INV] Ingredients error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách nguyên liệu.' });
  }
});

router.post('/ingredients', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { name, unit, min_stock_central, min_stock_booth } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập tên nguyên liệu.' });
    }
    const [ins] = await pool.query(
      `INSERT INTO ingredients (name, unit, min_stock_central, min_stock_booth) VALUES (?, ?, ?, ?)`,
      [
        name.trim(),
        (unit || 'cái').trim(),
        Number(min_stock_central || 50),
        Number(min_stock_booth || 15),
      ]
    );
    res.status(201).json({ id: ins.insertId, message: 'Đã thêm nguyên liệu mới.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Nguyên liệu này đã tồn tại.' });
    }
    console.error('[INV] Create ingredient error:', err);
    res.status(500).json({ error: 'Không thể thêm nguyên liệu.' });
  }
});

router.put('/ingredients/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, unit, min_stock_central, min_stock_booth } = req.body || {};
    const [existing] = await pool.query('SELECT * FROM ingredients WHERE id = ?', [id]);
    if (!existing.length) return res.status(404).json({ error: 'Không tìm thấy nguyên liệu.' });

    await pool.query(
      `UPDATE ingredients SET name = ?, unit = ?, min_stock_central = ?, min_stock_booth = ? WHERE id = ?`,
      [
        name ? name.trim() : existing[0].name,
        unit ? unit.trim() : existing[0].unit,
        min_stock_central !== undefined ? Number(min_stock_central) : existing[0].min_stock_central,
        min_stock_booth !== undefined ? Number(min_stock_booth) : existing[0].min_stock_booth,
        id,
      ]
    );
    res.json({ message: 'Đã cập nhật nguyên liệu.' });
  } catch (err) {
    console.error('[INV] Update ingredient error:', err);
    res.status(500).json({ error: 'Không thể cập nhật nguyên liệu.' });
  }
});

// Aggregated + per-booth stock summary
router.get('/summary', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const [ingredients] = await pool.query(
      `SELECT id, name, unit, min_stock_central, min_stock_booth FROM ingredients WHERE is_active = 1 ORDER BY id ASC`
    );

    let boothWhere = 'WHERE is_deleted = 0';
    const boothParams = [];
    if (req.user.role === 'manager') {
      if (!req.user.booth_id) return res.json({ booths: [], items: [] });
      boothWhere += ' AND id = ?';
      boothParams.push(req.user.booth_id);
    }

    const [booths] = await pool.query(
      `SELECT id, name, status FROM booths ${boothWhere} ORDER BY id ASC`,
      boothParams
    );

    const [stocks] = await pool.query(
      `SELECT ingredient_id, booth_id, location_key, quantity FROM inventory_stocks`
    );

    const stockMap = new Map();
    for (const st of stocks) {
      stockMap.set(`${st.ingredient_id}_${st.location_key}`, Number(st.quantity));
    }

    const items = ingredients.map((ing) => {
      const centralQty = stockMap.get(`${ing.id}_central`) || 0;
      const byBooth = {};
      let boothsTotal = 0;

      for (const b of booths) {
        const q = stockMap.get(`${ing.id}_booth_${b.id}`) || 0;
        byBooth[b.id] = q;
        boothsTotal += q;
      }

      const totalQty = req.user.role === 'admin' ? centralQty + boothsTotal : boothsTotal;
      const minCentral = Number(ing.min_stock_central);
      const minBooth = Number(ing.min_stock_booth);

      const lowBooths = booths
        .filter((b) => (byBooth[b.id] || 0) <= minBooth)
        .map((b) => b.name);

      return {
        id: ing.id,
        name: ing.name,
        unit: ing.unit,
        min_stock_central: minCentral,
        min_stock_booth: minBooth,
        central_qty: req.user.role === 'admin' ? centralQty : null,
        by_booth: byBooth,
        booths_total: boothsTotal,
        total_qty: totalQty,
        is_low_central: req.user.role === 'admin' && centralQty <= minCentral,
        low_booths: lowBooths,
      };
    });

    res.json({ booths, items });
  } catch (err) {
    console.error('[INV] Summary error:', err);
    res.status(500).json({ error: 'Không thể tải tồn kho.' });
  }
});

// Stock import / export / transfer
router.post('/transactions', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { mode, booth_id, items, note, transacted_at } = req.body || {};
    // mode: 'import_central' | 'export_central' | 'transfer_to_booth' | 'import_booth' | 'export_booth'
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất một nguyên liệu.' });
    }

    const validModes = ['import_central', 'export_central', 'transfer_to_booth', 'import_booth', 'export_booth'];
    if (!validModes.includes(mode)) {
      return res.status(400).json({ error: 'Chế độ nhập/xuất không hợp lệ.' });
    }

    if (['import_central', 'export_central', 'transfer_to_booth'].includes(mode) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Chỉ Admin mới có quyền thao tác trên Kho tổng.' });
    }

    let targetBoothId = booth_id ? Number(booth_id) : null;
    if (['transfer_to_booth', 'import_booth', 'export_booth'].includes(mode)) {
      if (req.user.role === 'manager') {
        targetBoothId = req.user.booth_id;
      }
      if (!targetBoothId) {
        return res.status(400).json({ error: 'Vui lòng chọn quầy hàng.' });
      }
    }

    const txTime = transacted_at
      ? String(transacted_at).replace('T', ' ').slice(0, 19)
      : null;

    await conn.beginTransaction();

    for (const item of items) {
      const ingId = Number(item.ingredient_id);
      const qty = Number(item.quantity);
      const unitCost = item.unit_cost !== undefined && item.unit_cost !== '' ? Number(item.unit_cost) : null;
      if (!ingId || !Number.isFinite(qty) || qty <= 0) {
        throw new Error('Số lượng nguyên liệu phải lớn hơn 0.');
      }

      if (mode === 'import_central') {
        const bal = await adjustStock(conn, ingId, null, qty);
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, unit_cost, balance_after, performed_by, note, transacted_at)
           VALUES (?, NULL, 'import_central', 'in', ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
          [ingId, qty, unitCost, bal, req.user.id, note || 'Nhập hàng kho tổng', txTime]
        );
      } else if (mode === 'export_central') {
        const bal = await adjustStock(conn, ingId, null, -qty);
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, unit_cost, balance_after, performed_by, note, transacted_at)
           VALUES (?, NULL, 'export_central', 'out', ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
          [ingId, qty, unitCost, bal, req.user.id, note || 'Xuất hàng kho tổng', txTime]
        );
      } else if (mode === 'transfer_to_booth') {
        const centralBal = await adjustStock(conn, ingId, null, -qty);
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, unit_cost, balance_after, performed_by, note, transacted_at)
           VALUES (?, NULL, 'transfer_out_central', 'out', ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
          [ingId, qty, unitCost, centralBal, req.user.id, note || `Chuyển kho sang quầy #${targetBoothId}`, txTime]
        );

        const boothBal = await adjustStock(conn, ingId, targetBoothId, qty);
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, unit_cost, balance_after, performed_by, note, transacted_at)
           VALUES (?, ?, 'transfer_in_booth', 'in', ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
          [ingId, targetBoothId, qty, unitCost, boothBal, req.user.id, note || 'Nhận chuyển hàng từ kho tổng', txTime]
        );
      } else if (mode === 'import_booth') {
        const boothBal = await adjustStock(conn, ingId, targetBoothId, qty);
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, unit_cost, balance_after, performed_by, note, transacted_at)
           VALUES (?, ?, 'import_booth', 'in', ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
          [ingId, targetBoothId, qty, unitCost, boothBal, req.user.id, note || 'Nhập hàng tại quầy', txTime]
        );
      } else if (mode === 'export_booth') {
        const boothBal = await adjustStock(conn, ingId, targetBoothId, -qty);
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, unit_cost, balance_after, performed_by, note, transacted_at)
           VALUES (?, ?, 'export_booth', 'out', ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
          [ingId, targetBoothId, qty, unitCost, boothBal, req.user.id, note || 'Xuất hàng tại quầy', txTime]
        );
      }
    }

    await conn.commit();
    res.status(201).json({ message: 'Đã ghi nhận phiếu nhập/xuất kho thành công.' });
  } catch (err) {
    await conn.rollback();
    console.error('[INV] Transaction error:', err);
    res.status(400).json({ error: err.message || 'Không thể ghi nhận giao dịch kho.' });
  } finally {
    conn.release();
  }
});

// Stock transaction history (with timestamp & performer)
router.get('/transactions', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { scope, booth_id, ingredient_id, from, to, limit } = req.query;
    const conds = [];
    const params = [];

    if (req.user.role === 'manager') {
      if (!req.user.booth_id) return res.json({ transactions: [] });
      conds.push('st.booth_id = ?');
      params.push(req.user.booth_id);
    } else {
      if (scope === 'central') {
        conds.push('st.booth_id IS NULL');
      } else if (scope === 'booth' && booth_id) {
        conds.push('st.booth_id = ?');
        params.push(Number(booth_id));
      } else if (booth_id) {
        conds.push('st.booth_id = ?');
        params.push(Number(booth_id));
      }
    }

    if (ingredient_id) {
      conds.push('st.ingredient_id = ?');
      params.push(Number(ingredient_id));
    }
    if (from) {
      conds.push('DATE(st.transacted_at) >= ?');
      params.push(from);
    }
    if (to) {
      conds.push('DATE(st.transacted_at) <= ?');
      params.push(to);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const maxRows = Math.min(Number(limit || 200), 500);

    const [rows] = await pool.query(
      `SELECT st.*, i.name AS ingredient_name, i.unit,
              b.name AS booth_name,
              u.full_name AS performed_by_name, u.username AS performed_by_username
       FROM stock_transactions st
       JOIN ingredients i ON i.id = st.ingredient_id
       LEFT JOIN booths b ON b.id = st.booth_id
       JOIN users u ON u.id = st.performed_by
       ${whereSql}
       ORDER BY st.transacted_at DESC, st.id DESC
       LIMIT ?`,
      [...params, maxRows]
    );

    res.json({
      transactions: rows.map((r) => ({
        ...r,
        quantity: Number(r.quantity),
        balance_after: Number(r.balance_after),
        unit_cost: r.unit_cost !== null ? Number(r.unit_cost) : null,
      })),
    });
  } catch (err) {
    console.error('[INV] History error:', err);
    res.status(500).json({ error: 'Không thể tải lịch sử nhập/xuất kho.' });
  }
});

// Inventory movement charts by day / month / year
router.get('/charts', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { groupBy = 'day', scope = 'all', booth_id, ingredient_id, from, to } = req.query;
    const formatMap = {
      day: '%Y-%m-%d',
      month: '%Y-%m',
      year: '%Y',
    };
    const dateFmt = formatMap[groupBy] || '%Y-%m-%d';

    const conds = [];
    const params = [];

    if (req.user.role === 'manager') {
      if (!req.user.booth_id) return res.json({ timeline: [], currentLevels: [] });
      conds.push('st.booth_id = ?');
      params.push(req.user.booth_id);
    } else {
      if (scope === 'central') {
        conds.push('st.booth_id IS NULL');
      } else if (scope === 'booth' && booth_id) {
        conds.push('st.booth_id = ?');
        params.push(Number(booth_id));
      } else if (booth_id) {
        conds.push('st.booth_id = ?');
        params.push(Number(booth_id));
      }
    }

    if (ingredient_id) {
      conds.push('st.ingredient_id = ?');
      params.push(Number(ingredient_id));
    }
    if (from) {
      conds.push('DATE(st.transacted_at) >= ?');
      params.push(from);
    }
    if (to) {
      conds.push('DATE(st.transacted_at) <= ?');
      params.push(to);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const [timeline] = await pool.query(
      `SELECT DATE_FORMAT(st.transacted_at, ?) AS period,
              ROUND(SUM(CASE WHEN st.direction = 'in' THEN st.quantity ELSE 0 END), 2) AS total_in,
              ROUND(SUM(CASE WHEN st.direction = 'out' THEN st.quantity ELSE 0 END), 2) AS total_out,
              COUNT(*) AS tx_count
       FROM stock_transactions st
       ${whereSql}
       GROUP BY period
       ORDER BY period ASC`,
      [dateFmt, ...params]
    );

    // Current stock levels per ingredient for bar chart
    const levelConds = ['i.is_active = 1'];
    const levelParams = [];
    let stockJoinCond = 's.ingredient_id = i.id';

    if (req.user.role === 'manager') {
      stockJoinCond += ' AND s.booth_id = ?';
      levelParams.push(req.user.booth_id);
    } else if (scope === 'central') {
      stockJoinCond += ' AND s.booth_id IS NULL';
    } else if (booth_id) {
      stockJoinCond += ' AND s.booth_id = ?';
      levelParams.push(Number(booth_id));
    }

    const [currentLevels] = await pool.query(
      `SELECT i.id, i.name, i.unit,
              ROUND(COALESCE(SUM(s.quantity), 0), 2) AS quantity
       FROM ingredients i
       LEFT JOIN inventory_stocks s ON ${stockJoinCond}
       WHERE ${levelConds.join(' AND ')}
       GROUP BY i.id
       ORDER BY i.id ASC`,
      levelParams
    );

    res.json({
      timeline: timeline.map((t) => ({
        period: t.period,
        total_in: Number(t.total_in),
        total_out: Number(t.total_out),
        net: Number((Number(t.total_in) - Number(t.total_out)).toFixed(2)),
        tx_count: Number(t.tx_count),
      })),
      currentLevels: currentLevels.map((c) => ({
        ...c,
        quantity: Number(c.quantity),
      })),
    });
  } catch (err) {
    console.error('[INV] Charts error:', err);
    res.status(500).json({ error: 'Không thể tải biểu đồ tồn kho.' });
  }
});

module.exports = router;
module.exports.adjustStock = adjustStock;
