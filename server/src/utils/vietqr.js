const QRCode = require('qrcode');

const VIETNAM_BANKS = [
  { code: 'VCB', shortName: 'Vietcombank', bin: '970436' },
  { code: 'MB', shortName: 'MB Bank', bin: '970422' },
  { code: 'TCB', shortName: 'Techcombank', bin: '970407' },
  { code: 'BIDV', shortName: 'BIDV', bin: '970418' },
  { code: 'ICB', shortName: 'VietinBank', bin: '970415' },
  { code: 'ACB', shortName: 'ACB', bin: '970416' },
  { code: 'VPB', shortName: 'VPBank', bin: '970432' },
  { code: 'TPB', shortName: 'TPBank', bin: '970423' },
  { code: 'STB', shortName: 'Sacombank', bin: '970403' },
  { code: 'VBA', shortName: 'Agribank', bin: '970405' },
  { code: 'HDB', shortName: 'HDBank', bin: '970437' },
  { code: 'VIB', shortName: 'VIB', bin: '970441' },
  { code: 'SHB', shortName: 'SHB', bin: '970443' },
  { code: 'OCB', shortName: 'OCB', bin: '970448' },
  { code: 'MSB', shortName: 'MSB', bin: '970426' },
  { code: 'EIB', shortName: 'Eximbank', bin: '970431' },
  { code: 'SEAB', shortName: 'SeABank', bin: '970440' },
  { code: 'LPB', shortName: 'LPBank', bin: '970449' },
  { code: 'NAB', shortName: 'Nam A Bank', bin: '970428' },
  { code: 'ABB', shortName: 'ABBANK', bin: '970425' },
  { code: 'BVB', shortName: 'BVBank (VietCapital)', bin: '970454' },
  { code: 'CAKE', shortName: 'CAKE by VPBank', bin: '546034' },
  { code: 'TIMO', shortName: 'Timo by BVBank', bin: '963388' },
];

function tlv(tag, value) {
  const str = String(value);
  const len = String(str.length).padStart(2, '0');
  return `${tag}${len}${str}`;
}

function crc16CcittFalse(input) {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function sanitizeAscii(text, maxLen = 50) {
  if (!text) return '';
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9\s\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Builds an EMVCo / NAPAS 247 VietQR payload string.
 * Compatible with all Vietnamese banking apps (VCB, MB, TCB, BIDV, ACB, MoMo, etc.).
 */
function buildVietQrPayload({ bankBin, accountNumber, amount, description }) {
  const cleanBin = String(bankBin || '').replace(/\D/g, '');
  const cleanAcc = String(accountNumber || '').replace(/\s+/g, '');
  if (!cleanBin || !cleanAcc) {
    throw new Error('Thiếu mã BIN ngân hàng hoặc số tài khoản.');
  }

  const numAmount = Math.round(Number(amount || 0));
  const hasAmount = Number.isFinite(numAmount) && numAmount > 0;
  const cleanDesc = sanitizeAscii(description || '', 50);

  // Tag 38: Merchant Account Information (NAPAS VietQR)
  const beneficiary = tlv('00', cleanBin) + tlv('01', cleanAcc);
  const merchantAccountInfo =
    tlv('00', 'A000000727') +
    tlv('01', beneficiary) +
    tlv('02', 'QRIBFTTA'); // NAPAS 247 fast transfer to bank account

  let payload = '';
  payload += tlv('00', '01'); // Payload Format Indicator
  payload += tlv('01', hasAmount ? '12' : '11'); // 12 = Dynamic (with amount), 11 = Static
  payload += tlv('38', merchantAccountInfo);
  payload += tlv('53', '704'); // Currency: VND (ISO 4217 = 704)
  if (hasAmount) {
    payload += tlv('54', String(numAmount));
  }
  payload += tlv('58', 'VN'); // Country Code
  if (cleanDesc) {
    payload += tlv('62', tlv('08', cleanDesc)); // Additional Data Field: Purpose of Transaction
  }

  // Tag 63: CRC16-CCITT-FALSE
  const toCrc = `${payload}6304`;
  const crc = crc16CcittFalse(toCrc);
  return `${toCrc}${crc}`;
}

async function generateVietQrImage({ bankBin, accountNumber, amount, description }) {
  const payload = buildVietQrPayload({ bankBin, accountNumber, amount, description });
  const dataUrl = await QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: {
      dark: '#1c1917',
      light: '#ffffff',
    },
  });
  return { payload, dataUrl };
}

module.exports = {
  VIETNAM_BANKS,
  sanitizeAscii,
  buildVietQrPayload,
  generateVietQrImage,
};
