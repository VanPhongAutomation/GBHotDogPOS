const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../db/pool');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || password === undefined || password === '') {
      return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
    }

    const [rows] = await pool.query(
      `SELECT u.id, u.username, u.full_name, u.password_hash, u.role, u.booth_id, u.phone,
              u.is_active, u.must_change_password,
              b.name AS booth_name, b.address AS booth_address, b.status AS booth_status
       FROM users u
       LEFT JOIN booths b ON b.id = u.booth_id
       WHERE u.username = ?`,
      [username.trim()]
    );

    if (!rows.length) {
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ error: 'Tài khoản đã bị vô hiệu hóa. Liên hệ Admin.' });
    }

    const valid = await bcrypt.compare(String(password), user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }

    const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    delete user.password_hash;

    res.json({ token, user });
  } catch (err) {
    console.error('[AUTH] Login error:', err);
    res.status(500).json({ error: 'Lỗi đăng nhập máy chủ.' });
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.post('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.' });
    }
    if (String(newPassword).length < 4) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 4 ký tự.' });
    }

    const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!rows.length) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    }

    const valid = await bcrypt.compare(String(currentPassword), rows[0].password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
    }

    const newHash = await bcrypt.hash(String(newPassword), 10);
    await pool.query(
      'UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?',
      [newHash, req.user.id]
    );

    res.json({ message: 'Đổi mật khẩu thành công!' });
  } catch (err) {
    console.error('[AUTH] Change password error:', err);
    res.status(500).json({ error: 'Không thể đổi mật khẩu.' });
  }
});

module.exports = router;
