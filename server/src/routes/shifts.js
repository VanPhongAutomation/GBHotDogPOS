const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const { booth_id, date, from, to } = req.query;
    const conditions = [];
    const params = [];

    if (req.user.role !== 'admin') {
      if (!req.user.booth_id) return res.json({ shifts: [] });
      conditions.push('s.booth_id = ?');
      params.push(req.user.booth_id);
    } else if (booth_id) {
      conditions.push('s.booth_id = ?');
      params.push(Number(booth_id));
    }

    if (date) {
      conditions.push('s.shift_date = ?');
      params.push(date);
    } else {
      if (from) {
        conditions.push('s.shift_date >= ?');
        params.push(from);
      }
      if (to) {
        conditions.push('s.shift_date <= ?');
        params.push(to);
      }
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [shifts] = await pool.query(
      `SELECT s.*, b.name AS booth_name,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
              COALESCE(SUM(CASE WHEN i.status = 'unpaid' THEN 1 ELSE 0 END), 0) AS unpaid_count
       FROM shifts s
       JOIN booths b ON b.id = s.booth_id
       LEFT JOIN invoices i ON i.shift_id = s.id
       ${whereSql}
       GROUP BY s.id
       ORDER BY s.shift_date DESC, s.start_time ASC`,
      params
    );

    if (!shifts.length) {
      return res.json({ shifts: [] });
    }

    const shiftIds = shifts.map((s) => s.id);
    const [assignments] = await pool.query(
      `SELECT sa.shift_id, u.id AS user_id, u.username, u.full_name, u.role
       FROM shift_assignments sa
       JOIN users u ON u.id = sa.user_id
       WHERE sa.shift_id IN (?)
       ORDER BY FIELD(u.role, 'manager', 'staff'), u.full_name ASC`,
      [shiftIds]
    );

    const assignMap = new Map();
    for (const a of assignments) {
      if (!assignMap.has(a.shift_id)) assignMap.set(a.shift_id, []);
      assignMap.get(a.shift_id).push({
        id: a.user_id,
        username: a.username,
        full_name: a.full_name,
        role: a.role,
      });
    }

    res.json({
      shifts: shifts.map((s) => ({
        ...s,
        revenue: Number(s.revenue),
        paid_count: Number(s.paid_count),
        unpaid_count: Number(s.unpaid_count),
        staff: assignMap.get(s.id) || [],
      })),
    });
  } catch (err) {
    console.error('[SHIFTS] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách ca làm việc.' });
  }
});

router.post('/', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { booth_id, shift_date, shift_name, start_time, end_time, status, staff_ids, notes } = req.body || {};
    const targetBoothId = req.user.role === 'manager' ? req.user.booth_id : Number(booth_id);

    if (!targetBoothId) {
      return res.status(400).json({ error: 'Vui lòng chọn quầy hàng.' });
    }
    if (!shift_date || !shift_name) {
      return res.status(400).json({ error: 'Vui lòng nhập ngày và tên ca làm việc.' });
    }

    const validStatus = ['scheduled', 'open', 'closed'].includes(status) ? status : 'open';

    await conn.beginTransaction();
    const [ins] = await conn.query(
      `INSERT INTO shifts (booth_id, shift_date, shift_name, start_time, end_time, status, created_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetBoothId,
        shift_date,
        shift_name.trim(),
        start_time || '07:00:00',
        end_time || '14:00:00',
        validStatus,
        req.user.id,
        notes ? notes.trim() : null,
      ]
    );

    const shiftId = ins.insertId;
    if (Array.isArray(staff_ids) && staff_ids.length) {
      for (const uid of staff_ids) {
        await conn.query(
          `INSERT IGNORE INTO shift_assignments (shift_id, user_id, assigned_by) VALUES (?, ?, ?)`,
          [shiftId, Number(uid), req.user.id]
        );
      }
    }

    await conn.commit();
    res.status(201).json({ id: shiftId, message: 'Đã tạo ca và phân công nhân viên.' });
  } catch (err) {
    await conn.rollback();
    console.error('[SHIFTS] Create error:', err);
    res.status(500).json({ error: 'Không thể tạo ca làm việc.' });
  } finally {
    conn.release();
  }
});

router.put('/:id', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM shifts WHERE id = ?', [id]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Không tìm thấy ca làm việc.' });
    }

    if (req.user.role === 'manager' && existing[0].booth_id !== req.user.booth_id) {
      return res.status(403).json({ error: 'Bạn chỉ có thể chỉnh sửa ca của quầy mình quản lý.' });
    }

    const { shift_date, shift_name, start_time, end_time, status, staff_ids, notes } = req.body || {};

    await conn.beginTransaction();
    await conn.query(
      `UPDATE shifts
       SET shift_date = ?, shift_name = ?, start_time = ?, end_time = ?, status = ?, notes = ?
       WHERE id = ?`,
      [
        shift_date || existing[0].shift_date,
        shift_name ? shift_name.trim() : existing[0].shift_name,
        start_time || existing[0].start_time,
        end_time || existing[0].end_time,
        ['scheduled', 'open', 'closed'].includes(status) ? status : existing[0].status,
        notes !== undefined ? (notes ? notes.trim() : null) : existing[0].notes,
        id,
      ]
    );

    if (Array.isArray(staff_ids)) {
      await conn.query('DELETE FROM shift_assignments WHERE shift_id = ?', [id]);
      for (const uid of staff_ids) {
        await conn.query(
          `INSERT IGNORE INTO shift_assignments (shift_id, user_id, assigned_by) VALUES (?, ?, ?)`,
          [id, Number(uid), req.user.id]
        );
      }
    }

    await conn.commit();
    res.json({ message: 'Đã cập nhật ca làm việc.' });
  } catch (err) {
    await conn.rollback();
    console.error('[SHIFTS] Update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật ca làm việc.' });
  } finally {
    conn.release();
  }
});

router.delete('/:id', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM shifts WHERE id = ?', [id]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Không tìm thấy ca làm việc.' });
    }
    if (req.user.role === 'manager' && existing[0].booth_id !== req.user.booth_id) {
      return res.status(403).json({ error: 'Bạn không có quyền xoá ca của quầy khác.' });
    }

    const [[{ invCount }]] = await pool.query('SELECT COUNT(*) AS invCount FROM invoices WHERE shift_id = ?', [id]);
    if (invCount > 0) {
      return res.status(400).json({ error: 'Ca này đã phát sinh hoá đơn nên không thể xoá. Hãy đóng ca thay vì xoá.' });
    }

    await pool.query('DELETE FROM shifts WHERE id = ?', [id]);
    res.json({ message: 'Đã xoá ca làm việc.' });
  } catch (err) {
    console.error('[SHIFTS] Delete error:', err);
    res.status(500).json({ error: 'Không thể xoá ca.' });
  }
});

module.exports = router;
