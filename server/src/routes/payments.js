const express = require('express');
const { pool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { VIETNAM_BANKS, generateVietQrImage, sanitizeAscii } = require('../utils/vietqr');

const router = express.Router();

let cachedRate = { vndPerUsd: 25450, updatedAt: null, fetchedAt: 0 };

router.get('/exchange-rate', async (_req, res) => {
  const ONE_HOUR = 60 * 60 * 1000;
  if (cachedRate.fetchedAt && Date.now() - cachedRate.fetchedAt < ONE_HOUR) {
    return res.json({
      vnd_per_usd: cachedRate.vndPerUsd,
      updated_at: cachedRate.updatedAt,
      source: 'cache',
    });
  }
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const rate = Number(data?.rates?.VND);
    if (!Number.isFinite(rate) || rate < 10000) throw new Error('Invalid rate');
    cachedRate = {
      vndPerUsd: Math.round(rate),
      updatedAt: data.time_last_update_utc || new Date().toISOString(),
      fetchedAt: Date.now(),
    };
    return res.json({
      vnd_per_usd: cachedRate.vndPerUsd,
      updated_at: cachedRate.updatedAt,
      source: 'live',
    });
  } catch (err) {
    console.error('[PAYMENTS] Exchange rate fetch error:', err.message);
    return res.json({
      vnd_per_usd: cachedRate.vndPerUsd,
      updated_at: cachedRate.updatedAt,
      source: 'fallback',
    });
  }
});

async function resolveBankSettingForBooth(boothId) {
  const keys = boothId ? [`booth_${boothId}`, 'default'] : ['default'];
  const [rows] = await pool.query(
    `SELECT bs.*, b.name AS booth_name
     FROM bank_settings bs
     LEFT JOIN booths b ON b.id = bs.booth_id
     WHERE bs.scope_key IN (?) AND bs.is_enabled = 1`,
    [keys]
  );

  if (!rows.length) return null;
  const boothSpecific = boothId ? rows.find((r) => r.scope_key === `booth_${boothId}`) : null;
  return boothSpecific || rows.find((r) => r.scope_key === 'default') || null;
}

router.get('/banks', authenticate, (_req, res) => {
  res.json({ banks: VIETNAM_BANKS });
});

router.get('/bank-settings', authenticate, async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT bs.*, b.name AS booth_name, u.full_name AS updated_by_name
       FROM bank_settings bs
       LEFT JOIN booths b ON b.id = bs.booth_id
       LEFT JOIN users u ON u.id = bs.updated_by
       ORDER BY bs.booth_id IS NOT NULL, bs.booth_id ASC`
    );
    res.json({
      settings: rows.map((r) => ({
        ...r,
        is_enabled: Boolean(r.is_enabled),
      })),
    });
  } catch (err) {
    console.error('[PAYMENTS] List bank settings error:', err);
    res.status(500).json({ error: 'Không thể tải cấu hình ngân hàng.' });
  }
});

router.put('/bank-settings', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      booth_id,
      bank_bin,
      bank_short_name,
      account_number,
      account_name,
      transfer_prefix,
      is_enabled,
    } = req.body || {};

    const cleanBin = String(bank_bin || '').replace(/\D/g, '');
    const cleanAcc = String(account_number || '').replace(/\s+/g, '');
    const cleanName = sanitizeAscii(account_name || '', 120).toUpperCase();
    const cleanPrefix = sanitizeAscii(transfer_prefix || 'GBHD', 20).toUpperCase() || 'GBHD';

    if (!cleanBin || cleanBin.length < 6) {
      return res.status(400).json({ error: 'Vui lòng chọn ngân hàng hoặc nhập mã BIN hợp lệ (6 số).' });
    }
    if (!cleanAcc) {
      return res.status(400).json({ error: 'Vui lòng nhập số tài khoản ngân hàng.' });
    }
    if (!cleanName) {
      return res.status(400).json({ error: 'Vui lòng nhập tên chủ tài khoản.' });
    }

    const targetBoothId = booth_id ? Number(booth_id) : null;
    const scopeKey = targetBoothId ? `booth_${targetBoothId}` : 'default';
    const bankMeta = VIETNAM_BANKS.find((b) => b.bin === cleanBin);
    const shortName = (bank_short_name || bankMeta?.shortName || `BIN ${cleanBin}`).trim();
    const enabledVal = is_enabled === false ? 0 : 1;

    await pool.query(
      `INSERT INTO bank_settings
        (booth_id, scope_key, bank_bin, bank_short_name, account_number, account_name, transfer_prefix, is_enabled, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        bank_bin = VALUES(bank_bin),
        bank_short_name = VALUES(bank_short_name),
        account_number = VALUES(account_number),
        account_name = VALUES(account_name),
        transfer_prefix = VALUES(transfer_prefix),
        is_enabled = VALUES(is_enabled),
        updated_by = VALUES(updated_by)`,
      [
        targetBoothId,
        scopeKey,
        cleanBin,
        shortName,
        cleanAcc,
        cleanName,
        cleanPrefix,
        enabledVal,
        req.user.id,
      ]
    );

    res.json({ message: 'Đã lưu cấu hình tài khoản ngân hàng nhận chuyển khoản!' });
  } catch (err) {
    console.error('[PAYMENTS] Save bank setting error:', err);
    res.status(500).json({ error: 'Không thể lưu cấu hình ngân hàng.' });
  }
});

router.delete('/bank-settings/:scopeKey', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const scopeKey = req.params.scopeKey;
    const [result] = await pool.query('DELETE FROM bank_settings WHERE scope_key = ?', [scopeKey]);
    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Không tìm thấy cấu hình ngân hàng.' });
    }
    res.json({ message: 'Đã xoá cấu hình ngân hàng.' });
  } catch (err) {
    console.error('[PAYMENTS] Delete bank setting error:', err);
    res.status(500).json({ error: 'Không thể xoá cấu hình ngân hàng.' });
  }
});

// Preview VietQR for POS draft bill or Admin Bank Settings test
router.post('/preview-qr', authenticate, async (req, res) => {
  try {
    const {
      booth_id,
      amount,
      description,
      bank_bin,
      bank_short_name,
      account_number,
      account_name,
      transfer_prefix,
    } = req.body || {};

    let bankCfg = null;
    if (bank_bin && account_number) {
      bankCfg = {
        bank_bin,
        bank_short_name: bank_short_name || 'Ngân hàng',
        account_number,
        account_name: sanitizeAscii(account_name || '', 120).toUpperCase(),
        transfer_prefix: sanitizeAscii(transfer_prefix || 'GBHD', 20).toUpperCase() || 'GBHD',
      };
    } else {
      const targetBooth = req.user.role === 'admin' ? Number(booth_id || 0) : req.user.booth_id;
      bankCfg = await resolveBankSettingForBooth(targetBooth || null);
    }

    if (!bankCfg) {
      return res.json({ configured: false });
    }

    const cleanAmount = Math.round(Number(amount || 0));
    const desc = sanitizeAscii(
      description || `${bankCfg.transfer_prefix} THANH TOAN HOTDOG`,
      50
    );

    const { payload, dataUrl } = await generateVietQrImage({
      bankBin: bankCfg.bank_bin,
      accountNumber: bankCfg.account_number,
      amount: cleanAmount,
      description: desc,
    });

    res.json({
      configured: true,
      amount: cleanAmount,
      bank_bin: bankCfg.bank_bin,
      bank_short_name: bankCfg.bank_short_name,
      account_number: bankCfg.account_number,
      account_name: bankCfg.account_name,
      transfer_content: desc,
      qr_payload: payload,
      qr_data_url: dataUrl,
    });
  } catch (err) {
    console.error('[PAYMENTS] Preview QR error:', err);
    res.status(400).json({ error: err.message || 'Không thể tạo mã QR.' });
  }
});

module.exports = router;
module.exports.resolveBankSettingForBooth = resolveBankSettingForBooth;
