const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    let whereSql = '';
    const params = [];

    if (req.user.role === 'manager') {
      if (!req.user.booth_id) {
        return res.json({ users: [] });
      }
      whereSql = 'WHERE u.booth_id = ?';
      params.push(req.user.booth_id);
    }

    const [users] = await pool.query(
      `SELECT u.id, u.username, u.full_name, u.role, u.booth_id, u.phone,
              u.is_active, u.must_change_password, u.created_at,
              b.name AS booth_name
       FROM users u
       LEFT JOIN booths b ON b.id = u.booth_id
       ${whereSql}
       ORDER BY FIELD(u.role, 'admin', 'manager', 'staff'), u.id ASC`,
      params
    );

    res.json({
      users: users.map((u) => ({
        ...u,
        is_active: Boolean(u.is_active),
        must_change_password: Boolean(u.must_change_password),
      })),
    });
  } catch (err) {
    console.error('[USERS] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách người dùng.' });
  }
});

router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { username, full_name, password, role, booth_id, phone } = req.body || {};
    if (!username || !full_name) {
      return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và họ tên.' });
    }
    const cleanUser = username.trim().toLowerCase();
    const validRole = ['admin', 'manager', 'staff'].includes(role) ? role : 'staff';
    const rawPassword = password && String(password).length > 0 ? String(password) : '1';
    const mustChange = rawPassword === '1' ? 1 : 0;
    const hash = await bcrypt.hash(rawPassword, 10);

    const [ins] = await pool.query(
      `INSERT INTO users (username, full_name, password_hash, role, booth_id, phone, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        cleanUser,
        full_name.trim(),
        hash,
        validRole,
        validRole === 'admin' ? null : booth_id ? Number(booth_id) : null,
        phone ? phone.trim() : null,
        mustChange,
      ]
    );

    res.status(201).json({ id: ins.insertId, message: 'Đã tạo tài khoản mới thành công.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại.' });
    }
    console.error('[USERS] Create error:', err);
    res.status(500).json({ error: 'Không thể tạo tài khoản.' });
  }
});

router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { full_name, role, booth_id, phone, is_active } = req.body || {};

    const [existing] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    }

    const nextRole = ['admin', 'manager', 'staff'].includes(role) ? role : existing[0].role;
    const nextBoothId =
      nextRole === 'admin'
        ? null
        : booth_id !== undefined
        ? booth_id
          ? Number(booth_id)
          : null
        : existing[0].booth_id;

    // Prevent admin from locking themselves out
    if (id === req.user.id && (is_active === false || nextRole !== 'admin')) {
      return res.status(400).json({ error: 'Không thể tự hạ quyền hoặc khóa tài khoản đang đăng nhập.' });
    }

    await pool.query(
      `UPDATE users SET full_name = ?, role = ?, booth_id = ?, phone = ?, is_active = ? WHERE id = ?`,
      [
        full_name !== undefined ? full_name.trim() : existing[0].full_name,
        nextRole,
        nextBoothId,
        phone !== undefined ? (phone ? phone.trim() : null) : existing[0].phone,
        is_active !== undefined ? (is_active ? 1 : 0) : existing[0].is_active,
        id,
      ]
    );

    res.json({ message: 'Đã cập nhật tài khoản.' });
  } catch (err) {
    console.error('[USERS] Update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật tài khoản.' });
  }
});

// Admin resets user password to default "1"
router.post('/:id/reset-password', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT id, username, full_name FROM users WHERE id = ?', [id]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    }

    const defaultHash = await bcrypt.hash('1', 10);
    await pool.query(
      'UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?',
      [defaultHash, id]
    );

    res.json({
      message: `Đã reset mật khẩu của ${existing[0].full_name} (${existing[0].username}) về mặc định là "1".`,
    });
  } catch (err) {
    console.error('[USERS] Reset password error:', err);
    res.status(500).json({ error: 'Không thể reset mật khẩu.' });
  }
});

module.exports = router;
