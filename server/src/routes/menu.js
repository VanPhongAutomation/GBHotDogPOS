const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

const isServerless = Boolean(process.env.VERCEL);
const uploadDir = path.resolve(__dirname, '../../uploads/menu');
if (!isServerless) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = isServerless
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
        const base = path
          .basename(file.originalname || 'hotdog', ext)
          .replace(/[^a-zA-Z0-9_-]/g, '-')
          .slice(0, 40);
        cb(null, `${base}-${Date.now()}${ext}`);
      },
    });

function resolveUploadedImageUrl(file) {
  if (!file) return null;
  if (isServerless && file.buffer) {
    return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
  }
  return `/uploads/menu/${file.filename}`;
}

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ hỗ trợ file ảnh (JPG, PNG, WEBP, GIF).'));
    }
  },
});

router.get('/', authenticate, async (_req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT id, name, description, price, image_url, category, is_available, created_at, updated_at
       FROM menu_items
       WHERE is_deleted = 0
       ORDER BY id ASC`
    );

    const [recipes] = await pool.query(
      `SELECT r.menu_item_id, r.ingredient_id, r.quantity_required, i.name AS ingredient_name, i.unit
       FROM menu_item_recipes r
       JOIN ingredients i ON i.id = r.ingredient_id`
    );

    const recipeMap = new Map();
    for (const r of recipes) {
      if (!recipeMap.has(r.menu_item_id)) recipeMap.set(r.menu_item_id, []);
      recipeMap.get(r.menu_item_id).push({
        ingredient_id: r.ingredient_id,
        ingredient_name: r.ingredient_name,
        unit: r.unit,
        quantity_required: Number(r.quantity_required),
      });
    }

    const result = items.map((it) => ({
      ...it,
      price: Number(it.price),
      is_available: Boolean(it.is_available),
      recipes: recipeMap.get(it.id) || [],
    }));

    res.json({ items: result });
  } catch (err) {
    console.error('[MENU] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách menu.' });
  }
});

router.post('/', authenticate, requireRole('admin'), upload.single('image'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { name, description, price, category, is_available, image_url, recipes } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập tên món.' });
    }
    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      return res.status(400).json({ error: 'Giá tiền không hợp lệ.' });
    }

    const finalImageUrl = req.file ? resolveUploadedImageUrl(req.file) : image_url || null;

    await conn.beginTransaction();
    const [ins] = await conn.query(
      `INSERT INTO menu_items (name, description, price, image_url, category, is_available)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        description ? description.trim() : null,
        Math.round(numPrice),
        finalImageUrl,
        category || 'Hotdog',
        is_available === 'false' || is_available === false ? 0 : 1,
      ]
    );

    const menuId = ins.insertId;
    if (recipes) {
      const parsed = typeof recipes === 'string' ? JSON.parse(recipes) : recipes;
      if (Array.isArray(parsed)) {
        for (const r of parsed) {
          if (r.ingredient_id && Number(r.quantity_required) > 0) {
            await conn.query(
              `INSERT INTO menu_item_recipes (menu_item_id, ingredient_id, quantity_required)
               VALUES (?, ?, ?)
               ON DUPLICATE KEY UPDATE quantity_required = VALUES(quantity_required)`,
              [menuId, Number(r.ingredient_id), Number(r.quantity_required)]
            );
          }
        }
      }
    }

    await conn.commit();
    res.status(201).json({ id: menuId, message: 'Đã thêm món mới vào menu.' });
  } catch (err) {
    await conn.rollback();
    console.error('[MENU] Create error:', err);
    res.status(500).json({ error: err.message || 'Không thể thêm món mới.' });
  } finally {
    conn.release();
  }
});

router.put('/:id', authenticate, requireRole('admin'), upload.single('image'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM menu_items WHERE id = ? AND is_deleted = 0', [id]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Không tìm thấy món trong menu.' });
    }

    const { name, description, price, category, is_available, image_url, recipes } = req.body || {};
    const finalImageUrl = req.file
      ? resolveUploadedImageUrl(req.file)
      : image_url !== undefined
      ? image_url
      : existing[0].image_url;

    const finalPrice = price !== undefined ? Math.round(Number(price)) : Number(existing[0].price);
    const finalAvail =
      is_available !== undefined
        ? is_available === 'false' || is_available === false || is_available === '0'
          ? 0
          : 1
        : existing[0].is_available;

    await conn.beginTransaction();
    await conn.query(
      `UPDATE menu_items
       SET name = ?, description = ?, price = ?, image_url = ?, category = ?, is_available = ?
       WHERE id = ?`,
      [
        name !== undefined ? name.trim() : existing[0].name,
        description !== undefined ? description.trim() : existing[0].description,
        finalPrice,
        finalImageUrl,
        category !== undefined ? category : existing[0].category,
        finalAvail,
        id,
      ]
    );

    if (recipes !== undefined) {
      const parsed = typeof recipes === 'string' ? JSON.parse(recipes) : recipes;
      if (Array.isArray(parsed)) {
        await conn.query('DELETE FROM menu_item_recipes WHERE menu_item_id = ?', [id]);
        for (const r of parsed) {
          if (r.ingredient_id && Number(r.quantity_required) > 0) {
            await conn.query(
              `INSERT INTO menu_item_recipes (menu_item_id, ingredient_id, quantity_required)
               VALUES (?, ?, ?)`,
              [id, Number(r.ingredient_id), Number(r.quantity_required)]
            );
          }
        }
      }
    }

    await conn.commit();
    res.json({ message: 'Đã cập nhật món thành công.' });
  } catch (err) {
    await conn.rollback();
    console.error('[MENU] Update error:', err);
    res.status(500).json({ error: err.message || 'Không thể cập nhật món.' });
  } finally {
    conn.release();
  }
});

router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query(
      'UPDATE menu_items SET is_deleted = 1, is_available = 0 WHERE id = ? AND is_deleted = 0',
      [id]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Không tìm thấy món.' });
    }
    res.json({ message: 'Đã gỡ món khỏi menu.' });
  } catch (err) {
    console.error('[MENU] Delete error:', err);
    res.status(500).json({ error: 'Không thể xoá món.' });
  }
});

module.exports = router;
