import { useState } from 'react';
import {
  Database,
  Flame,
  FlaskConical,
  Lock,
  RotateCcw,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, AppMode, resetDemoData, setAppMode, setToken } from '../api';
import { User } from '../types';

interface Props {
  onLoginSuccess: (user: User, mode: AppMode) => void;
}

export default function LoginPage({ onLoginSuccess }: Props) {
  const [mode, setMode] = useState<AppMode>('production');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  function switchMode(nextMode: AppMode) {
    setMode(nextMode);
    setError('');
    setNotice('');
    if (nextMode === 'demo') {
      setUsername('admin');
      setPassword('admin123');
    } else {
      setUsername('');
      setPassword('');
    }
  }

  function handleResetDemo() {
    resetDemoData();
    setNotice('Đã khôi phục toàn bộ dữ liệu Demo tạm về trạng thái ban đầu!');
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      setAppMode(mode);
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setToken(data.token);
      onLoginSuccess(data.user, mode);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-stone-900 via-stone-800 to-red-950 p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Left Hero */}
        <div
          className={`relative hidden md:flex flex-col justify-between p-9 text-white transition-colors ${
            mode === 'demo'
              ? 'bg-gradient-to-br from-amber-600 via-orange-600 to-red-700'
              : 'bg-gradient-to-br from-red-600 via-red-700 to-amber-600'
          }`}
        >
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white/15 px-3.5 py-2 backdrop-blur-xs">
              <Flame className="h-6 w-6 text-amber-300" />
              <span className="text-lg font-extrabold tracking-tight">GB HotDog</span>
            </div>
            <h1 className="mt-8 text-3xl font-extrabold leading-tight">
              Hệ thống quản lý bán hàng & kho nguyên liệu
            </h1>
            <p className="mt-3 text-sm text-amber-100/90 leading-relaxed">
              Bán hàng POS nhanh gọn, tạo mã VietQR tự động theo từng hoá đơn, quản lý đa điểm bán,
              phân ca nhân viên, tồn kho nguyên liệu và báo cáo doanh thu ngày/tháng/năm.
            </p>
          </div>

          {mode === 'production' ? (
            <div className="rounded-2xl bg-black/20 p-4 text-xs space-y-1.5 backdrop-blur-xs">
              <div className="flex items-center gap-1.5 font-bold text-emerald-300 uppercase tracking-wider text-[11px]">
                <Database className="h-3.5 w-3.5" /> Chế độ Production (Mặc định)
              </div>
              <p className="text-white/85 leading-relaxed">
                Kết nối trực tiếp với cơ sở dữ liệu <strong>MySQL thực tế</strong> (máy chủ nội bộ /
                MySQL Cloud). Toàn bộ hoá đơn, tồn kho và doanh thu được lưu trữ an toàn và độc lập
                hoàn toàn với bản Demo.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-black/25 p-4 text-xs space-y-1.5 backdrop-blur-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-200 uppercase tracking-wider text-[11px]">
                <FlaskConical className="h-3.5 w-3.5" /> Tài khoản Demo (Dữ liệu tạm)
              </div>
              <div className="flex justify-between">
                <span className="text-white/80">Admin:</span>
                <span className="font-mono font-semibold">admin / admin123</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/80">Quản lý Quầy 1:</span>
                <span className="font-mono font-semibold">quanly1 / 123456</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/80">Nhân viên Quầy 1:</span>
                <span className="font-mono font-semibold">nhanvien1 / 123456</span>
              </div>
              <div className="pt-1 text-[11px] text-amber-100/80">
                * Không kết nối MySQL thật — mọi thao tác chỉ lưu tạm và có thể Reset bất cứ lúc nào.
              </div>
            </div>
          )}
        </div>

        {/* Right Form */}
        <div className="p-8 md:p-10 flex flex-col justify-center">
          <div className="md:hidden flex items-center gap-2 mb-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white">
              <Flame className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold text-stone-900">GB HotDog</span>
          </div>

          {/* Environment Switcher: Production (Default) vs Demo */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1.5 mb-6">
            <button
              type="button"
              onClick={() => switchMode('production')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                mode === 'production'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <Database className="h-3.5 w-3.5 text-emerald-600" />
              Production
            </button>
            <button
              type="button"
              onClick={() => switchMode('demo')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                mode === 'demo'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Demo (Dữ liệu tạm)
            </button>
          </div>

          <h2 className="text-2xl font-extrabold text-stone-900">
            {mode === 'production' ? 'Đăng nhập Production' : 'Trải nghiệm Demo'}
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            {mode === 'production'
              ? 'Đăng nhập bằng tài khoản trên cơ sở dữ liệu MySQL thực tế.'
              : 'Chọn 1 trong 3 cấp tài khoản mẫu để trải nghiệm đầy đủ tính năng trên dữ liệu tạm.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                Tên đăng nhập
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={mode === 'demo' ? 'admin / quanly1 / nhanvien1' : 'Nhập tên đăng nhập'}
                  className="w-full rounded-xl border border-stone-300 pl-10 pr-4 py-2.5 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1.5">Mật khẩu</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-stone-300 pl-10 pr-4 py-2.5 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full rounded-xl py-3 text-sm font-bold text-white shadow-lg transition cursor-pointer disabled:opacity-60 ${
                mode === 'demo'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-600 shadow-amber-500/20 hover:from-amber-600 hover:to-orange-700'
                  : 'bg-gradient-to-r from-red-600 to-amber-500 shadow-red-600/20 hover:from-red-700 hover:to-amber-600'
              }`}
            >
              {loading
                ? 'Đang đăng nhập...'
                : mode === 'demo'
                ? 'Vào chế độ Demo'
                : 'Đăng nhập Production'}
            </button>
          </form>

          {mode === 'demo' && (
            <div className="mt-5 pt-4 border-t border-stone-100 space-y-2.5">
              <div className="text-[11px] font-semibold text-stone-500">
                Chọn nhanh 1 trong 3 tài khoản mẫu:
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUsername('admin');
                    setPassword('admin123');
                  }}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('quanly1');
                    setPassword('123456');
                  }}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Quản lý 1
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('nhanvien1');
                    setPassword('123456');
                  }}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Nhân viên 1
                </button>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
                  title="Đặt lại toàn bộ dữ liệu Demo về ban đầu"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Demo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
