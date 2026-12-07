const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    let whereSql = 'WHERE b.is_deleted = 0';
    const params = [];

    if (req.user.role !== 'admin' && req.user.booth_id) {
      whereSql += ' AND b.id = ?';
      params.push(req.user.booth_id);
    }

    const [booths] = await pool.query(
      `SELECT b.id, b.name, b.address, b.status, b.phone, b.created_at,
              COALESCE(SUM(CASE WHEN i.status = 'paid' AND DATE(i.created_at) = CURDATE() THEN i.total_amount ELSE 0 END), 0) AS today_revenue,
              COALESCE(SUM(CASE WHEN i.status = 'paid' AND DATE(i.created_at) = CURDATE() THEN 1 ELSE 0 END), 0) AS today_paid_count,
              COALESCE(SUM(CASE WHEN i.status = 'unpaid' AND DATE(i.created_at) = CURDATE() THEN 1 ELSE 0 END), 0) AS today_unpaid_count
       FROM booths b
       LEFT JOIN invoices i ON i.booth_id = b.id
       ${whereSql}
       GROUP BY b.id
       ORDER BY b.id ASC`,
      params
    );

    const [staffRows] = await pool.query(
      `SELECT id, username, full_name, role, booth_id, phone, is_active
       FROM users
       WHERE booth_id IS NOT NULL AND is_active = 1
       ORDER BY FIELD(role, 'manager', 'staff'), full_name ASC`
    );

    const staffByBooth = new Map();
    for (const s of staffRows) {
      if (!staffByBooth.has(s.booth_id)) staffByBooth.set(s.booth_id, []);
      staffByBooth.get(s.booth_id).push(s);
    }

    const data = booths.map((b) => {
      const members = staffByBooth.get(b.id) || [];
      return {
        ...b,
        today_revenue: Number(b.today_revenue),
        today_paid_count: Number(b.today_paid_count),
        today_unpaid_count: Number(b.today_unpaid_count),
        managers: members.filter((m) => m.role === 'manager'),
        staff: members,
      };
    });

    res.json({ booths: data });
  } catch (err) {
    console.error('[BOOTHS] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách quầy hàng.' });
  }
});

router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { name, address, status, phone } = req.body || {};
    if (!name || !address) {
      return res.status(400).json({ error: 'Vui lòng nhập tên quầy và địa chỉ.' });
    }
    const validStatus = status === 'closed' ? 'closed' : 'active';
    const [ins] = await pool.query(
      `INSERT INTO booths (name, address, status, phone) VALUES (?, ?, ?, ?)`,
      [name.trim(), address.trim(), validStatus, phone ? phone.trim() : null]
    );
    res.status(201).json({ id: ins.insertId, message: 'Đã thêm điểm bán mới.' });
  } catch (err) {
    console.error('[BOOTHS] Create error:', err);
    res.status(500).json({ error: 'Không thể thêm quầy hàng.' });
  }
});

router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, address, status, phone } = req.body || {};
    const [existing] = await pool.query('SELECT * FROM booths WHERE id = ? AND is_deleted = 0', [id]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Không tìm thấy điểm bán.' });
    }

    await pool.query(
      `UPDATE booths SET name = ?, address = ?, status = ?, phone = ? WHERE id = ?`,
      [
        name !== undefined ? name.trim() : existing[0].name,
        address !== undefined ? address.trim() : existing[0].address,
        status === 'closed' || status === 'active' ? status : existing[0].status,
        phone !== undefined ? (phone ? phone.trim() : null) : existing[0].phone,
        id,
      ]
    );
    res.json({ message: 'Đã cập nhật thông tin quầy.' });
  } catch (err) {
    console.error('[BOOTHS] Update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật quầy.' });
  }
});

router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query(
      `UPDATE booths SET is_deleted = 1, status = 'closed' WHERE id = ? AND is_deleted = 0`,
      [id]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Không tìm thấy điểm bán.' });
    }
    res.json({ message: 'Đã gỡ điểm bán khỏi hệ thống.' });
  } catch (err) {
    console.error('[BOOTHS] Delete error:', err);
    res.status(500).json({ error: 'Không thể xoá điểm bán.' });
  }
});

module.exports = router;
