const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/revenue', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { groupBy = 'day', booth_id, from, to } = req.query;
    const formatMap = {
      day: '%Y-%m-%d',
      month: '%Y-%m',
      year: '%Y',
    };
    const dateFmt = formatMap[groupBy] || '%Y-%m-%d';

    const conds = [];
    const params = [];

    if (req.user.role === 'manager') {
      if (!req.user.booth_id) {
        return res.json({
          summary: {
            total_revenue: 0,
            unpaid_amount: 0,
            cancelled_amount: 0,
            paid_count: 0,
            unpaid_count: 0,
            cancelled_count: 0,
            today_revenue: 0,
            total_items_sold: 0,
          },
          timeline: [],
          byBooth: [],
          byShift: [],
          byStaff: [],
          topItems: [],
        });
      }
      conds.push('i.booth_id = ?');
      params.push(req.user.booth_id);
    } else if (booth_id) {
      conds.push('i.booth_id = ?');
      params.push(Number(booth_id));
    }

    if (from) {
      conds.push('DATE(i.created_at) >= ?');
      params.push(from);
    }
    if (to) {
      conds.push('DATE(i.created_at) <= ?');
      params.push(to);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    // 1. Overall summary
    const [[sumRow]] = await pool.query(
      `SELECT
        COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) AS total_revenue,
        COALESCE(SUM(CASE WHEN i.status = 'unpaid' THEN i.total_amount ELSE 0 END), 0) AS unpaid_amount,
        COALESCE(SUM(CASE WHEN i.status = 'cancelled' THEN i.total_amount ELSE 0 END), 0) AS cancelled_amount,
        COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
        COALESCE(SUM(CASE WHEN i.status = 'unpaid' THEN 1 ELSE 0 END), 0) AS unpaid_count,
        COALESCE(SUM(CASE WHEN i.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count,
        COALESCE(SUM(CASE WHEN i.status = 'paid' AND DATE(i.created_at) = CURDATE() THEN i.total_amount ELSE 0 END), 0) AS today_revenue
       FROM invoices i
       ${whereSql}`,
      params
    );

    const [[itemsSum]] = await pool.query(
      `SELECT COALESCE(SUM(ii.quantity), 0) AS total_items_sold
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       ${whereSql ? `${whereSql} AND i.status = 'paid'` : `WHERE i.status = 'paid'`}`,
      params
    );

    // 2. Timeline by day/month/year
    const [timeline] = await pool.query(
      `SELECT DATE_FORMAT(i.created_at, ?) AS period,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN i.status = 'unpaid' THEN i.total_amount ELSE 0 END), 0) AS unpaid_amount,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
              COALESCE(SUM(CASE WHEN i.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count
       FROM invoices i
       ${whereSql}
       GROUP BY period
       ORDER BY period ASC`,
      [dateFmt, ...params]
    );

    // 3. By Booth
    const [byBooth] = await pool.query(
      `SELECT b.id AS booth_id, b.name AS booth_name, b.address, b.status,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN i.status = 'unpaid' THEN i.total_amount ELSE 0 END), 0) AS unpaid_amount,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
              COALESCE(SUM(CASE WHEN i.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count
       FROM booths b
       LEFT JOIN invoices i ON i.booth_id = b.id
         ${from ? 'AND DATE(i.created_at) >= ?' : ''}
         ${to ? 'AND DATE(i.created_at) <= ?' : ''}
       WHERE b.is_deleted = 0
         ${req.user.role === 'manager' ? 'AND b.id = ?' : booth_id ? 'AND b.id = ?' : ''}
       GROUP BY b.id
       ORDER BY revenue DESC, b.id ASC`,
      [
        ...(from ? [from] : []),
        ...(to ? [to] : []),
        ...(req.user.role === 'manager' ? [req.user.booth_id] : booth_id ? [Number(booth_id)] : []),
      ]
    );

    // 4. By Shift
    const [byShift] = await pool.query(
      `SELECT s.id AS shift_id, s.shift_date, s.shift_name, s.start_time, s.end_time,
              b.name AS booth_name,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
              COALESCE(SUM(CASE WHEN i.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count
       FROM invoices i
       JOIN shifts s ON s.id = i.shift_id
       JOIN booths b ON b.id = s.booth_id
       ${whereSql}
       GROUP BY s.id
       ORDER BY s.shift_date DESC, s.start_time ASC`,
      params
    );

    // 5. By Staff
    const [byStaff] = await pool.query(
      `SELECT u.id AS staff_id, u.full_name AS staff_name, u.username, u.role,
              b.name AS booth_name,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN i.total_amount ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN i.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
              COALESCE(SUM(CASE WHEN i.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count
       FROM invoices i
       JOIN users u ON u.id = i.staff_id
       LEFT JOIN booths b ON b.id = u.booth_id
       ${whereSql}
       GROUP BY u.id
       ORDER BY revenue DESC`,
      params
    );

    // 6. Top Menu Items
    const [topItems] = await pool.query(
      `SELECT ii.item_name,
              SUM(ii.quantity) AS total_qty,
              SUM(ii.subtotal) AS total_revenue
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       ${whereSql ? `${whereSql} AND i.status = 'paid'` : `WHERE i.status = 'paid'`}
       GROUP BY ii.item_name
       ORDER BY total_qty DESC`,
      params
    );

    const paidCount = Number(sumRow.paid_count);
    const totalRev = Number(sumRow.total_revenue);

    res.json({
      summary: {
        total_revenue: totalRev,
        unpaid_amount: Number(sumRow.unpaid_amount),
        cancelled_amount: Number(sumRow.cancelled_amount),
        paid_count: paidCount,
        unpaid_count: Number(sumRow.unpaid_count),
        cancelled_count: Number(sumRow.cancelled_count),
        today_revenue: Number(sumRow.today_revenue),
        avg_order_value: paidCount > 0 ? Math.round(totalRev / paidCount) : 0,
        total_items_sold: Number(itemsSum.total_items_sold),
      },
      timeline: timeline.map((t) => ({
        period: t.period,
        revenue: Number(t.revenue),
        unpaid_amount: Number(t.unpaid_amount),
        paid_count: Number(t.paid_count),
        cancelled_count: Number(t.cancelled_count),
      })),
      byBooth: byBooth.map((b) => ({
        ...b,
        revenue: Number(b.revenue),
        unpaid_amount: Number(b.unpaid_amount),
        paid_count: Number(b.paid_count),
        cancelled_count: Number(b.cancelled_count),
      })),
      byShift: byShift.map((s) => ({
        ...s,
        revenue: Number(s.revenue),
        paid_count: Number(s.paid_count),
        cancelled_count: Number(s.cancelled_count),
      })),
      byStaff: byStaff.map((st) => ({
        ...st,
        revenue: Number(st.revenue),
        paid_count: Number(st.paid_count),
        cancelled_count: Number(st.cancelled_count),
      })),
      topItems: topItems.map((it) => ({
        item_name: it.item_name,
        total_qty: Number(it.total_qty),
        total_revenue: Number(it.total_revenue),
      })),
    });
  } catch (err) {
    console.error('[ANALYTICS] Revenue error:', err);
    res.status(500).json({ error: 'Không thể tổng hợp báo cáo doanh thu.' });
  }
});

module.exports = router;
