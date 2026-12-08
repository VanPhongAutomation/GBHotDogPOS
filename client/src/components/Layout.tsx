import { ReactNode, useState } from 'react';
import {
  BarChart3,
  Boxes,
  CalendarClock,
  DollarSign,
  Flame,
  FlaskConical,
  KeyRound,
  Landmark,
  LogOut,
  Menu as MenuIcon,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Store,
  Users,
  UtensilsCrossed,
  Video,
  X,
} from 'lucide-react';
import { User } from '../types';
import { apiFetch, AppMode, roleLabel } from '../api';
import { refreshUsdRate, toggleCurrencyMode, useCurrency } from '../currency';
import NotificationBell from './NotificationBell';

export type NavTab =
  | 'pos'
  | 'invoices'
  | 'analytics'
  | 'inventory'
  | 'shifts'
  | 'booths'
  | 'cameras'
  | 'menu'
  | 'bank'
  | 'users';

interface Props {
  user: User;
  appMode: AppMode;
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  onLogout: () => void;
  onPasswordChanged: () => void;
  onResetDemo?: () => void;
  children: ReactNode;
}

export default function Layout({
  user,
  appMode,
  activeTab,
  onChangeTab,
  onLogout,
  onPasswordChanged,
  onResetDemo,
  children,
}: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(Boolean(user.must_change_password));
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const curr = useCurrency();

  const navItems: { id: NavTab; label: string; icon: typeof ShoppingBag; roles: string[] }[] = [
    { id: 'pos', label: 'Bán hàng (POS)', icon: ShoppingBag, roles: ['admin', 'manager', 'staff'] },
    { id: 'invoices', label: 'Hoá đơn', icon: ReceiptText, roles: ['admin', 'manager', 'staff'] },
    { id: 'analytics', label: 'Doanh thu & Báo cáo', icon: BarChart3, roles: ['admin', 'manager'] },
    { id: 'inventory', label: 'Kho & Nhập xuất', icon: Boxes, roles: ['admin', 'manager'] },
    { id: 'shifts', label: 'Ca làm việc', icon: CalendarClock, roles: ['admin', 'manager', 'staff'] },
    { id: 'booths', label: 'Điểm bán (Quầy)', icon: Store, roles: ['admin', 'manager'] },
    { id: 'cameras', label: 'Giám sát Camera', icon: Video, roles: ['admin', 'manager'] },
    { id: 'menu', label: 'Quản lý Menu', icon: UtensilsCrossed, roles: ['admin'] },
    { id: 'bank', label: 'Ngân hàng & QR', icon: Landmark, roles: ['admin'] },
    { id: 'users', label: 'Người dùng', icon: Users, roles: ['admin'] },
  ];

  const allowedNav = navItems.filter((item) => item.roles.includes(user.role));

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');
    if (newPassword !== confirmPassword) {
      setPwdError('Xác nhận mật khẩu mới không khớp.');
      return;
    }
    setPwdLoading(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwdSuccess('Đổi mật khẩu thành công!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onPasswordChanged();
      setTimeout(() => {
        setPwdModalOpen(false);
        setPwdSuccess('');
      }, 900);
    } catch (err: any) {
      setPwdError(err.message);
    } finally {
      setPwdLoading(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-stone-900 text-stone-100">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-stone-800">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-red-600 shadow-lg shadow-red-950/50">
          <Flame className="h-6 w-6 text-white" />
        </div>
        <div>
          <div className="text-base font-extrabold tracking-tight text-white">GB HotDog</div>
          <div className="text-[11px] font-medium text-amber-400">POS & Quản lý chuỗi</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onChangeTab(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-red-600 to-amber-500 text-white shadow-md shadow-red-950/30'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-white'
              }`}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-stone-800 p-4">
        <div className="rounded-xl bg-stone-800/80 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-white truncate">{user.full_name}</div>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                appMode === 'demo'
                  ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
              }`}
            >
              {appMode === 'demo' ? 'DEMO' : 'PROD'}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-400">
            <span className="inline-block rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
              {roleLabel(user.role)}
            </span>
            <span className="truncate">@{user.username}</span>
          </div>
          {user.booth_name && (
            <div className="mt-1.5 truncate text-[11px] text-stone-400">
              Quầy: <span className="text-stone-200">{user.booth_name}</span>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => setPwdModalOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-700 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-600 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Đổi MK
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600/20 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-600/30 cursor-pointer"
              title="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" />
              Thoát
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-stone-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-2.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden cursor-pointer"
              aria-label="Mở menu"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 font-extrabold text-stone-900 lg:hidden">
              <Flame className="h-5 w-5 text-red-600" />
              GB HotDog
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs text-stone-500">
              <span className="font-bold text-stone-800">
                {allowedNav.find((n) => n.id === activeTab)?.label}
              </span>
              {user.booth_name && (
                <>
                  <span>•</span>
                  <span>{user.booth_name}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live USD/VND rate pill on desktop when USD is active */}
            {curr.currency === 'USD' && (
              <div className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                <span className="tabular-nums">
                  1 USD = {curr.vndPerUsd.toLocaleString('vi-VN')}đ
                </span>
                <button
                  type="button"
                  onClick={() => refreshUsdRate(true)}
                  disabled={curr.loading}
                  className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  title="Cập nhật tỉ giá USD từ Internet"
                  aria-label="Cập nhật tỉ giá"
                >
                  <RefreshCw className={`h-3 w-3 ${curr.loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}

            {/* Currency Toggle Button (VND <-> USD) */}
            <button
              type="button"
              onClick={toggleCurrencyMode}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                curr.currency === 'USD'
                  ? 'border-emerald-500 bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
              }`}
              title={
                curr.currency === 'USD'
                  ? `Đang hiển thị USD (1 USD = ${curr.vndPerUsd.toLocaleString('vi-VN')}đ). Bấm để quay về VND.`
                  : 'Chuyển hiển thị số tiền sang USD (tỉ giá trực tuyến)'
              }
            >
              <DollarSign className="h-3.5 w-3.5" />
              <span>{curr.currency === 'USD' ? 'USD' : 'VND'}</span>
            </button>

            <NotificationBell user={user} onOpenInvoices={() => onChangeTab('invoices')} />
            <div className="text-xs font-semibold text-amber-600 lg:hidden">
              {roleLabel(user.role)}
            </div>
          </div>
        </header>

        {/* Compact mobile rate bar when USD is active */}
        {curr.currency === 'USD' && (
          <div className="sm:hidden flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-1.5 text-[11px] font-semibold text-emerald-800">
            <span className="tabular-nums">
              Tỉ giá trực tuyến: <strong>1 USD = {curr.vndPerUsd.toLocaleString('vi-VN')}đ</strong>
            </span>
            <button
              type="button"
              onClick={() => refreshUsdRate(true)}
              disabled={curr.loading}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
            >
              <RefreshCw className={`h-3 w-3 ${curr.loading ? 'animate-spin' : ''}`} /> Cập nhật
            </button>
          </div>
        )}

        {appMode === 'demo' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 md:px-6 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2 font-medium">
              <FlaskConical className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Chế độ DEMO:</strong> Dữ liệu chỉ lưu tạm trên trình duyệt, hoàn toàn tách
                biệt với MySQL Production.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {onResetDemo && (
                <button
                  onClick={onResetDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-600 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset dữ liệu Demo
                </button>
              )}
              <button
                onClick={onLogout}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                Chuyển tài khoản / Production
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-4 md:p-6">{children}</main>
      </div>

      {/* Change Password Modal */}
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">Đổi mật khẩu</h3>
              {!user.must_change_password && (
                <button
                  onClick={() => setPwdModalOpen(false)}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            {user.must_change_password && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                Mật khẩu của bạn vừa được Admin đặt lại về mặc định <strong>"1"</strong>. Vui lòng
                đổi sang mật khẩu mới để tiếp tục sử dụng.
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Mật khẩu hiện tại {user.must_change_password ? '(nhập: 1)' : ''}
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Mật khẩu mới (tối thiểu 4 ký tự)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>

              {pwdError && (
                <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {pwdError}
                </div>
              )}
              {pwdSuccess && (
                <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                  {pwdSuccess}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                {!user.must_change_password && (
                  <button
                    type="button"
                    onClick={() => setPwdModalOpen(false)}
                    className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Đóng
                  </button>
                )}
                <button
                  type="submit"
                  disabled={pwdLoading}
                  className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {pwdLoading ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
