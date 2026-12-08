import { useEffect, useState } from 'react';
import {
  MapPin,
  Pencil,
  Phone,
  Plus,
  Store,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { Booth, User } from '../types';
import { apiFetch, formatVND, roleLabel } from '../api';

interface Props {
  user: User;
  onOpenCamera?: (boothId: number) => void;
}

export default function BoothsPage({ user, onOpenCamera }: Props) {
  const [booths, setBooths] = useState<Booth[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Booth | null>(null);
  const [form, setForm] = useState({ name: '', address: '', phone: '', status: 'active' });

  async function loadBooths() {
    setLoading(true);
    try {
      const res = await apiFetch<{ booths: Booth[] }>('/api/booths');
      setBooths(res.booths);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBooths();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', address: '', phone: '', status: 'active' });
    setModalOpen(true);
  }

  function openEdit(b: Booth) {
    setEditing(b);
    setForm({
      name: b.name,
      address: b.address,
      phone: b.phone || '',
      status: b.status,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/booths/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiFetch('/api/booths', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setModalOpen(false);
      await loadBooths();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDelete(b: Booth) {
    if (!confirm(`Bạn chắc chắn muốn gỡ "${b.name}" khỏi danh sách điểm bán?`)) return;
    try {
      await apiFetch(`/api/booths/${b.id}`, { method: 'DELETE' });
      await loadBooths();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function toggleStatus(b: Booth) {
    try {
      await apiFetch(`/api/booths/${b.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: b.status === 'active' ? 'closed' : 'active' }),
      });
      await loadBooths();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Điểm bán (Quầy hàng)</h1>
          <p className="text-sm text-stone-500">
            Địa chỉ, trạng thái hoạt động/nghỉ, đội ngũ nhân viên & quản lý quầy, và doanh thu hôm
            nay.
          </p>
        </div>
        {user.role === 'admin' && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Thêm quầy mới
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-stone-400">Đang tải...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {booths.map((b) => (
            <div
              key={b.id}
              className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs hover:shadow-md transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      b.status === 'active'
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-stone-100 text-stone-400'
                    }`}
                  >
                    <Store className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-stone-900">{b.name}</h3>
                    <span
                      className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        b.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-stone-100 text-stone-600 border border-stone-200'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          b.status === 'active' ? 'bg-emerald-500' : 'bg-stone-400'
                        }`}
                      />
                      {b.status === 'active' ? 'Đang hoạt động' : 'Đang nghỉ'}
                    </span>
                  </div>
                </div>

                {user.role === 'admin' && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(b)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
                      title="Sửa quầy"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(b)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Gỡ quầy"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-stone-600">
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-stone-400 mt-0.5" />
                  <span>{b.address}</span>
                </div>
                {b.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                    <span>{b.phone}</span>
                  </div>
                )}
              </div>

              {/* Today Revenue Box */}
              <div className="mt-4 rounded-xl bg-gradient-to-r from-amber-50 to-red-50 border border-amber-200/70 p-3.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-amber-900">
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-red-600" /> Doanh thu hôm nay
                  </span>
                  <span>
                    {b.today_paid_count} đơn TT
                    {b.today_unpaid_count > 0 ? ` • ${b.today_unpaid_count} chờ` : ''}
                  </span>
                </div>
                <div className="mt-1 text-xl font-extrabold text-red-600 tabular-nums">
                  {formatVND(b.today_revenue)}
                </div>
              </div>

              {/* Staff & Manager List */}
              <div className="mt-4 flex-1 border-t border-stone-100 pt-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 mb-2">
                  <Users className="h-3.5 w-3.5 text-stone-400" />
                  Nhân sự quầy ({b.staff.length})
                </div>
                {b.staff.length === 0 ? (
                  <div className="text-xs text-stone-400 italic">Chưa phân công nhân viên</div>
                ) : (
                  <div className="space-y-1.5">
                    {b.staff.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between rounded-lg bg-stone-50 px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-semibold text-stone-800 flex items-center gap-1.5">
                          {st.role === 'manager' && (
                            <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                          )}
                          {st.full_name}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            st.role === 'manager'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {roleLabel(st.role)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex gap-2">
                {onOpenCamera && (
                  <button
                    onClick={() => onOpenCamera(b.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <Video className="h-3.5 w-3.5 text-red-600" /> Xem Camera
                  </button>
                )}
                {user.role === 'admin' && (
                  <button
                    onClick={() => toggleStatus(b)}
                    className="flex-1 rounded-xl border border-stone-200 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    {b.status === 'active' ? 'Chuyển Nghỉ' : 'Mở lại'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Create / Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-stone-900 mb-4">
              {editing ? 'Cập nhật điểm bán' : 'Thêm điểm bán mới'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Tên quầy</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="VD: Quầy 3 - Phan Xích Long"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Địa chỉ</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Số nhà, đường, quận..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="closed">Đang nghỉ</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {editing ? 'Lưu thay đổi' : 'Tạo quầy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
