const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Get notifications for current Admin (all booths) or Manager (their managed booth)
router.get('/', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 40), 100);
    const [rows] = await pool.query(
      `SELECT n.id, n.type, n.title, n.message, n.invoice_id, n.booth_id, n.actor_user_id,
              n.is_read, n.read_at, n.created_at,
              b.name AS booth_name,
              i.invoice_code, i.total_amount AS invoice_total,
              a.full_name AS actor_name, a.role AS actor_role
       FROM notifications n
       LEFT JOIN booths b ON b.id = n.booth_id
       LEFT JOIN invoices i ON i.id = n.invoice_id
       LEFT JOIN users a ON a.id = n.actor_user_id
       WHERE n.recipient_user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT ?`,
      [req.user.id, limit]
    );

    const [[{ unread_count }]] = await pool.query(
      `SELECT COUNT(*) AS unread_count
       FROM notifications
       WHERE recipient_user_id = ? AND is_read = 0`,
      [req.user.id]
    );

    res.json({
      unread_count: Number(unread_count),
      notifications: rows.map((r) => ({
        ...r,
        is_read: Boolean(r.is_read),
        invoice_total: r.invoice_total !== null ? Number(r.invoice_total) : null,
      })),
    });
  } catch (err) {
    console.error('[NOTIF] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách thông báo.' });
  }
});

// Mark single notification as read
router.patch('/:id/read', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await pool.query(
      `UPDATE notifications
       SET is_read = 1, read_at = NOW()
       WHERE id = ? AND recipient_user_id = ?`,
      [id, req.user.id]
    );
    res.json({ message: 'Đã đánh dấu đã đọc.' });
  } catch (err) {
    console.error('[NOTIF] Mark read error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái thông báo.' });
  }
});

// Mark all notifications as read
router.post('/read-all', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    await pool.query(
      `UPDATE notifications
       SET is_read = 1, read_at = NOW()
       WHERE recipient_user_id = ? AND is_read = 0`,
      [req.user.id]
    );
    res.json({ message: 'Đã đánh dấu đọc tất cả thông báo.' });
  } catch (err) {
    console.error('[NOTIF] Read all error:', err);
    res.status(500).json({ error: 'Không thể cập nhật thông báo.' });
  }
});

module.exports = router;
