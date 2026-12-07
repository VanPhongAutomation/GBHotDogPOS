import QRCode from 'qrcode';
import { VietnamBank } from '../types';

export const VIETNAM_BANKS: VietnamBank[] = [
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

function tlv(tag: string, value: string): string {
  const str = String(value);
  return `${tag}${String(str.length).padStart(2, '0')}${str}`;
}

function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function sanitizeAscii(text: string, maxLen = 50): string {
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

export async function generateBrowserVietQr(opts: {
  bankBin: string;
  accountNumber: string;
  amount: number;
  description: string;
}) {
  const cleanBin = String(opts.bankBin || '').replace(/\D/g, '');
  const cleanAcc = String(opts.accountNumber || '').replace(/\s+/g, '');
  if (!cleanBin || !cleanAcc) throw new Error('Thiếu mã BIN hoặc số tài khoản.');

  const numAmount = Math.round(Number(opts.amount || 0));
  const hasAmount = Number.isFinite(numAmount) && numAmount > 0;
  const cleanDesc = sanitizeAscii(opts.description || '', 50);

  const beneficiary = tlv('00', cleanBin) + tlv('01', cleanAcc);
  const merchantInfo = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');

  let payload = tlv('00', '01') + tlv('01', hasAmount ? '12' : '11') + tlv('38', merchantInfo) + tlv('53', '704');
  if (hasAmount) payload += tlv('54', String(numAmount));
  payload += tlv('58', 'VN');
  if (cleanDesc) payload += tlv('62', tlv('08', cleanDesc));

  const toCrc = `${payload}6304`;
  const fullPayload = `${toCrc}${crc16CcittFalse(toCrc)}`;

  const dataUrl = await QRCode.toDataURL(fullPayload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: { dark: '#1c1917', light: '#ffffff' },
  });

  return { payload: fullPayload, dataUrl };
}
