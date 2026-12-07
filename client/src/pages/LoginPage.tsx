import { useState } from 'react';
import { Flame, Lock, User as UserIcon } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { User } from '../types';

interface Props {
  onLoginSuccess: (user: User) => void;
}

export default function LoginPage({ onLoginSuccess }: Props) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setToken(data.token);
      onLoginSuccess(data.user);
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
        <div className="relative hidden md:flex flex-col justify-between bg-gradient-to-br from-red-600 via-red-700 to-amber-600 p-9 text-white">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white/15 px-3.5 py-2 backdrop-blur-xs">
              <Flame className="h-6 w-6 text-amber-300" />
              <span className="text-lg font-extrabold tracking-tight">GB HotDog</span>
            </div>
            <h1 className="mt-8 text-3xl font-extrabold leading-tight">
              Hệ thống quản lý bán hàng & kho nguyên liệu
            </h1>
            <p className="mt-3 text-sm text-amber-100/90 leading-relaxed">
              Bán hàng POS nhanh gọn, quản lý đa điểm bán, phân ca nhân viên, kiểm soát tồn kho
              tổng & theo quầy, cùng báo cáo doanh thu trực quan theo ngày, tháng, năm.
            </p>
          </div>

          <div className="rounded-2xl bg-black/20 p-4 text-xs space-y-1.5 backdrop-blur-xs">
            <div className="font-bold text-amber-200 uppercase tracking-wider text-[11px]">
              Tài khoản mẫu (3 cấp độ)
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
          </div>
        </div>

        {/* Right Form */}
        <div className="p-8 md:p-10 flex flex-col justify-center">
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white">
              <Flame className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold text-stone-900">GB HotDog</span>
          </div>

          <h2 className="text-2xl font-extrabold text-stone-900">Đăng nhập hệ thống</h2>
          <p className="mt-1 text-sm text-stone-500">
            Nhập tài khoản được cấp để bắt đầu ca làm việc.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
                  placeholder="vd: admin, quanly1, nhanvien1"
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

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-red-600 to-amber-500 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/20 hover:from-red-700 hover:to-amber-600 disabled:opacity-60 transition cursor-pointer"
            >
              {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setUsername('admin');
                setPassword('admin123');
              }}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('quanly1');
                setPassword('123456');
              }}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              Quản lý 1
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('nhanvien1');
                setPassword('123456');
              }}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              Nhân viên 1
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
