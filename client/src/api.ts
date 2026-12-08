import { handleDemoRequest } from './demo/demoApi';
import { resetDemoDb } from './demo/demoDb';
import { formatMoney, formatVndOnly } from './currency';

export type AppMode = 'production' | 'demo';

const TOKEN_KEY = 'gb_hotdog_token';
const MODE_KEY = 'gb_hotdog_app_mode';

export function getAppMode(): AppMode {
  return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'production';
}

export function setAppMode(mode: AppMode) {
  localStorage.setItem(MODE_KEY, mode);
}

export function resetDemoData() {
  resetDemoDb();
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();

  if (getAppMode() === 'demo') {
    return handleDemoRequest<T>(url, options, token);
  }

  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !url.includes('/api/auth/login')) {
      clearToken();
    }
    throw new Error(data.error || `Lỗi kết nối (${res.status})`);
  }
  return data as T;
}

export function formatVND(amount: number | string | null | undefined): string {
  return formatMoney(amount);
}

export { formatVndOnly };

export function formatNumber(n: number | string | null | undefined): string {
  const num = Number(n || 0);
  if (Number.isInteger(num)) return num.toLocaleString('vi-VN');
  return num.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

export function formatDateTime(dt: string | null | undefined): string {
  if (!dt) return '—';
  const clean = String(dt).replace('T', ' ').slice(0, 19);
  const [datePart, timePart] = clean.split(' ');
  if (!datePart) return dt;
  const [y, m, d] = datePart.split('-');
  return timePart ? `${d}/${m}/${y} ${timePart.slice(0, 5)}` : `${d}/${m}/${y}`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'manager':
      return 'Quản lý quầy';
    case 'staff':
      return 'Nhân viên';
    default:
      return role;
  }
}

export function invoiceStatusMeta(status: string) {
  switch (status) {
    case 'paid':
      return {
        label: 'Đã thanh toán',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'unpaid':
      return {
        label: 'Chưa thanh toán',
        cls: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'cancelled':
      return {
        label: 'Đã huỷ',
        cls: 'bg-red-50 text-red-700 border-red-200',
      };
    default:
      return { label: status, cls: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

export function txTypeLabel(type: string): string {
  const map: Record<string, string> = {
    import_central: 'Nhập kho tổng',
    export_central: 'Xuất kho tổng',
    import_booth: 'Nhập hàng quầy',
    export_booth: 'Xuất hàng quầy',
    transfer_out_central: 'Chuyển từ kho tổng',
    transfer_in_booth: 'Nhận từ kho tổng',
    sale_deduct: 'Trừ bán hàng',
    cancel_restore: 'Hoàn huỷ hoá đơn',
  };
  return map[type] || type;
}
