const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

const MEDIAMTX_INTERNAL_URL = (process.env.MEDIAMTX_INTERNAL_URL || 'http://127.0.0.1:8889').replace(/\/+$/, '');
const MEDIAMTX_API_URL = (process.env.MEDIAMTX_API_URL || 'http://127.0.0.1:9997').replace(/\/+$/, '');

function sanitizeStreamPath(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-/]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-/]+|[-/]+$/g, '')
    .slice(0, 100);
}

function yamlQuote(val) {
  return `'${String(val || '').replace(/'/g, "''")}'`;
}

// List cameras (Admin sees all + rtsp_url; Manager sees only their booth's active cameras WITHOUT rtsp_url)
router.get('/', authenticate, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const conds = ['b.is_deleted = 0'];
    const params = [];

    if (req.user.role === 'manager') {
      if (!req.user.booth_id) return res.json({ cameras: [] });
      conds.push('c.booth_id = ?');
      conds.push('c.is_active = 1');
      params.push(req.user.booth_id);
    } else if (req.query.booth_id) {
      conds.push('c.booth_id = ?');
      params.push(Number(req.query.booth_id));
    }

    const [rows] = await pool.query(
      `SELECT c.id, c.booth_id, c.name, c.stream_path, c.rtsp_url, c.mediamtx_host,
              c.webrtc_port, c.hls_port, c.playback_mode, c.is_active, c.notes,
              c.created_at, c.updated_at,
              b.name AS booth_name, b.address AS booth_address, b.status AS booth_status
       FROM cameras c
       JOIN booths b ON b.id = c.booth_id
       WHERE ${conds.join(' AND ')}
       ORDER BY c.booth_id ASC, c.id ASC`,
      params
    );

    const isAdmin = req.user.role === 'admin';
    res.json({
      cameras: rows.map((r) => ({
        id: r.id,
        booth_id: r.booth_id,
        booth_name: r.booth_name,
        booth_address: r.booth_address,
        booth_status: r.booth_status,
        name: r.name,
        stream_path: r.stream_path,
        rtsp_url: isAdmin ? r.rtsp_url : null,
        has_rtsp: Boolean(r.rtsp_url),
        mediamtx_host: r.mediamtx_host,
        webrtc_port: Number(r.webrtc_port || 8889),
        hls_port: Number(r.hls_port || 8888),
        playback_mode: r.playback_mode || 'whep',
        is_active: Boolean(r.is_active),
        notes: r.notes,
        created_at: r.created_at,
      })),
    });
  } catch (err) {
    console.error('[CAMERAS] List error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách camera.' });
  }
});

// Create camera (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      booth_id,
      name,
      stream_path,
      rtsp_url,
      mediamtx_host,
      webrtc_port,
      hls_port,
      playback_mode,
      is_active,
      notes,
    } = req.body || {};

    if (!booth_id) return res.status(400).json({ error: 'Vui lòng chọn điểm bán (quầy hàng).' });
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Vui lòng nhập tên camera.' });

    const cleanPath = sanitizeStreamPath(stream_path || `booth${booth_id}-${name}`);
    if (!cleanPath) return res.status(400).json({ error: 'Stream path MediaMTX không hợp lệ.' });

    const validMode = ['whep', 'iframe', 'hls'].includes(playback_mode) ? playback_mode : 'whep';

    const [ins] = await pool.query(
      `INSERT INTO cameras
        (booth_id, name, stream_path, rtsp_url, mediamtx_host, webrtc_port, hls_port, playback_mode, is_active, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(booth_id),
        String(name).trim(),
        cleanPath,
        rtsp_url ? String(rtsp_url).trim() : null,
        mediamtx_host ? String(mediamtx_host).trim() : null,
        Number(webrtc_port || 8889),
        Number(hls_port || 8888),
        validMode,
        is_active === false ? 0 : 1,
        notes ? String(notes).trim() : null,
      ]
    );

    res.status(201).json({ id: ins.insertId, stream_path: cleanPath, message: 'Đã thêm camera mới!' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Stream path này đã được dùng bởi camera khác.' });
    }
    console.error('[CAMERAS] Create error:', err);
    res.status(500).json({ error: 'Không thể thêm camera.' });
  }
});

// Update camera (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query('SELECT * FROM cameras WHERE id = ?', [id]);
    if (!existing.length) return res.status(404).json({ error: 'Không tìm thấy camera.' });

    const cur = existing[0];
    const {
      booth_id,
      name,
      stream_path,
      rtsp_url,
      mediamtx_host,
      webrtc_port,
      hls_port,
      playback_mode,
      is_active,
      notes,
    } = req.body || {};

    const cleanPath = stream_path !== undefined ? sanitizeStreamPath(stream_path) : cur.stream_path;
    if (!cleanPath) return res.status(400).json({ error: 'Stream path MediaMTX không hợp lệ.' });

    const validMode = ['whep', 'iframe', 'hls'].includes(playback_mode) ? playback_mode : cur.playback_mode;

    await pool.query(
      `UPDATE cameras
       SET booth_id = ?, name = ?, stream_path = ?, rtsp_url = ?, mediamtx_host = ?,
           webrtc_port = ?, hls_port = ?, playback_mode = ?, is_active = ?, notes = ?
       WHERE id = ?`,
      [
        booth_id !== undefined ? Number(booth_id) : cur.booth_id,
        name !== undefined ? String(name).trim() : cur.name,
        cleanPath,
        rtsp_url !== undefined ? (rtsp_url ? String(rtsp_url).trim() : null) : cur.rtsp_url,
        mediamtx_host !== undefined ? (mediamtx_host ? String(mediamtx_host).trim() : null) : cur.mediamtx_host,
        webrtc_port !== undefined ? Number(webrtc_port || 8889) : cur.webrtc_port,
        hls_port !== undefined ? Number(hls_port || 8888) : cur.hls_port,
        validMode,
        is_active !== undefined ? (is_active ? 1 : 0) : cur.is_active,
        notes !== undefined ? (notes ? String(notes).trim() : null) : cur.notes,
        id,
      ]
    );

    res.json({ message: 'Đã cập nhật thông tin camera.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Stream path này đã trùng với camera khác.' });
    }
    console.error('[CAMERAS] Update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật camera.' });
  }
});

// Delete camera (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM cameras WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Không tìm thấy camera.' });
    res.json({ message: 'Đã xoá camera.' });
  } catch (err) {
    console.error('[CAMERAS] Delete error:', err);
    res.status(500).json({ error: 'Không thể xoá camera.' });
  }
});

// Generate ready-to-use mediamtx.yml from configured cameras (Admin only)
router.get('/mediamtx-config', authenticate, requireRole('admin'), async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.name, c.stream_path, c.rtsp_url, c.is_active, b.name AS booth_name
       FROM cameras c
       JOIN booths b ON b.id = c.booth_id
       WHERE b.is_deleted = 0 AND c.is_active = 1
       ORDER BY c.booth_id ASC, c.id ASC`
    );

    const lines = [
      '# ============================================================',
      '# GB HotDog — File cấu hình MediaMTX tự động xuất từ hệ thống',
      '# Đặt file này cạnh mediamtx.exe trên máy chủ ở nhà (Tailscale)',
      '# Lưu trữ video thực hiện trực tiếp tại thẻ nhớ camera (record: no)',
      '# ============================================================',
      '',
      'logLevel: info',
      'api: yes',
      'apiAddress: 127.0.0.1:9997',
      '',
      'rtsp: yes',
      'rtspAddress: :8554',
      '',
      'webrtc: yes',
      'webrtcAddress: :8889',
      'webrtcAllowOrigin: "*"',
      'webrtcLocalUDPAddress: :8189',
      '',
      'hls: yes',
      'hlsAddress: :8888',
      'hlsAllowOrigin: "*"',
      '',
      'paths:',
    ];

    if (!rows.length) {
      lines.push('  # Chưa có camera nào được cấu hình.');
      lines.push('  # Ví dụ mẫu:');
      lines.push('  # quay1-cam1:');
      lines.push("  #   source: 'rtsp://admin:password@192.168.1.50:554/stream2'");
      lines.push('  #   sourceOnDemand: yes');
      lines.push('  #   rtspTransport: tcp');
      lines.push('  #   record: no');
    } else {
      for (const cam of rows) {
        lines.push(`  # ${cam.booth_name} — ${cam.name}`);
        lines.push(`  ${cam.stream_path}:`);
        if (cam.rtsp_url) {
          lines.push(`    source: ${yamlQuote(cam.rtsp_url)}`);
          lines.push('    sourceOnDemand: yes');
          lines.push('    sourceOnDemandCloseAfter: 20s');
          lines.push('    rtspTransport: tcp');
        } else {
          lines.push('    source: publisher');
        }
        lines.push('    record: no');
        lines.push('');
      }
    }

    res.json({
      filename: 'mediamtx.yml',
      camera_count: rows.length,
      yaml: lines.join('\n'),
    });
  } catch (err) {
    console.error('[CAMERAS] Export mediamtx.yml error:', err);
    res.status(500).json({ error: 'Không thể xuất file cấu hình MediaMTX.' });
  }
});

// Live-sync configured cameras into running local MediaMTX Control API (:9997) (Admin only)
router.post('/sync-mediamtx', authenticate, requireRole('admin'), async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.stream_path, c.rtsp_url
       FROM cameras c
       JOIN booths b ON b.id = c.booth_id
       WHERE b.is_deleted = 0 AND c.is_active = 1 AND c.rtsp_url IS NOT NULL AND c.rtsp_url <> ''`
    );

    if (!rows.length) {
      return res.status(400).json({
        error: 'Chưa có camera nào có link RTSP để đồng bộ sang MediaMTX.',
      });
    }

    let synced = 0;
    const failed = [];

    for (const cam of rows) {
      const payload = {
        source: cam.rtsp_url,
        sourceOnDemand: true,
        sourceOnDemandCloseAfter: '20s',
        rtspTransport: 'tcp',
        record: false,
      };
      const encodedPath = encodeURIComponent(cam.stream_path);
      try {
        // Try replace first (if exists), fallback to add
        let r = await fetch(`${MEDIAMTX_API_URL}/v3/config/paths/replace/${encodedPath}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (r.status === 404) {
          r = await fetch(`${MEDIAMTX_API_URL}/v3/config/paths/add/${encodedPath}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
        }
        if (!r.ok) {
          const txt = await r.text().catch(() => '');
          failed.push(`${cam.stream_path}: HTTP ${r.status} ${txt.slice(0, 80)}`);
        } else {
          synced++;
        }
      } catch (e) {
        failed.push(`${cam.stream_path}: ${e.message}`);
      }
    }

    if (synced === 0 && failed.length) {
      return res.status(502).json({
        error: `Không kết nối được MediaMTX Control API tại ${MEDIAMTX_API_URL}. Hãy chắc chắn MediaMTX đang chạy với "api: yes" trên máy chủ.`,
        details: failed,
      });
    }

    res.json({
      message: `Đã đồng bộ thành công ${synced}/${rows.length} camera sang MediaMTX!`,
      synced,
      failed,
    });
  } catch (err) {
    console.error('[CAMERAS] Sync MediaMTX error:', err);
    res.status(500).json({ error: 'Lỗi đồng bộ MediaMTX.' });
  }
});

// Authenticated WHEP WebRTC Signaling Proxy (Browser -> Express -> local MediaMTX :8889)
// Keeps camera permissions enforced by JWT + role/booth and avoids CORS issues!
router.post(
  '/:id/whep',
  authenticate,
  requireRole('admin', 'manager'),
  express.text({ type: ['application/sdp', 'text/plain'], limit: '1mb' }),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const [rows] = await pool.query('SELECT * FROM cameras WHERE id = ? AND is_active = 1', [id]);
      if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy camera đang hoạt động.' });

      const cam = rows[0];
      if (req.user.role === 'manager' && cam.booth_id !== req.user.booth_id) {
        return res.status(403).json({ error: 'Bạn chỉ có quyền xem camera của quầy mình quản lý.' });
      }

      const targetBase = cam.mediamtx_host
        ? /^https?:\/\//i.test(cam.mediamtx_host)
          ? cam.mediamtx_host.replace(/\/+$/, '')
          : `http://${cam.mediamtx_host}:${cam.webrtc_port || 8889}`
        : MEDIAMTX_INTERNAL_URL;

      const whepUrl = `${targetBase}/${cam.stream_path}/whep`;
      const sdpOffer = typeof req.body === 'string' ? req.body : '';
      if (!sdpOffer) {
        return res.status(400).json({ error: 'Thiếu SDP offer.' });
      }

      const upstream = await fetch(whepUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: sdpOffer,
      });

      const answerText = await upstream.text();
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          error: `MediaMTX từ chối kết nối luồng "${cam.stream_path}" (HTTP ${upstream.status}). Kiểm tra MediaMTX và link RTSP camera.`,
          detail: answerText.slice(0, 200),
        });
      }

      res.status(201).set('Content-Type', 'application/sdp').send(answerText);
    } catch (err) {
      console.error('[CAMERAS] WHEP proxy error:', err.message);
      res.status(502).json({
        error: `Không kết nối được MediaMTX (${MEDIAMTX_INTERNAL_URL}). Hãy kiểm tra MediaMTX đang chạy trên máy chủ.`,
      });
    }
  }
);

module.exports = router;
