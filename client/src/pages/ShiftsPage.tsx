import { useEffect, useState } from 'react';
import { CalendarClock, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Booth, Shift, User } from '../types';
import { apiFetch, formatVND, roleLabel, todayISO } from '../api';

interface Props {
  user: User;
}

export default function ShiftsPage({ user }: Props) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [booths, setBooths] = useState<Booth[]>([]);
  const [staffPool, setStaffPool] = useState<User[]>([]);
  const [filterBooth, setFilterBooth] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [form, setForm] = useState({
    booth_id: user.booth_id || 0,
    shift_date: todayISO(),
    shift_name: 'Ca sáng',
    start_time: '07:00',
    end_time: '14:00',
    status: 'open',
    staff_ids: [] as number[],
    notes: '',
  });

  const canManage = user.role === 'admin' || user.role === 'manager';

  async function loadAll() {
    try {
      const qs = new URLSearchParams();
      if (filterBooth) qs.set('booth_id', filterBooth);
      if (filterDate) qs.set('date', filterDate);

      const reqs: Promise<any>[] = [apiFetch<{ shifts: Shift[] }>(`/api/shifts?${qs.toString()}`)];
      if (canManage) {
        reqs.push(apiFetch<{ booths: Booth[] }>('/api/booths'));
        reqs.push(apiFetch<{ users: User[] }>('/api/users'));
      }
      const [sRes, bRes, uRes] = await Promise.all(reqs);
      setShifts(sRes.shifts);
      if (bRes) setBooths(bRes.booths);
      if (uRes) setStaffPool(uRes.users.filter((u: User) => u.is_active));
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [filterBooth, filterDate]);

  function openCreate() {
    setEditing(null);
    const defaultBooth = user.booth_id || booths[0]?.id || 0;
    setForm({
      booth_id: defaultBooth,
      shift_date: todayISO(),
      shift_name: 'Ca sáng',
      start_time: '07:00',
      end_time: '14:00',
      status: 'open',
      staff_ids: [],
      notes: '',
    });
    setModalOpen(true);
  }

  function openEdit(sh: Shift) {
    setEditing(sh);
    setForm({
      booth_id: sh.booth_id,
      shift_date: sh.shift_date,
      shift_name: sh.shift_name,
      start_time: sh.start_time.slice(0, 5),
      end_time: sh.end_time.slice(0, 5),
      status: sh.status,
      staff_ids: sh.staff.map((s) => s.id),
      notes: sh.notes || '',
    });
    setModalOpen(true);
  }

  function toggleStaff(uid: number) {
    setForm((prev) => ({
      ...prev,
      staff_ids: prev.staff_ids.includes(uid)
        ? prev.staff_ids.filter((id) => id !== uid)
        : [...prev.staff_ids, uid],
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        start_time: `${form.start_time}:00`,
        end_time: `${form.end_time}:00`,
      };
      if (editing) {
        await apiFetch(`/api/shifts/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/shifts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDelete(sh: Shift) {
    if (!confirm(`Xoá ca "${sh.shift_name}" ngày ${sh.shift_date}?`)) return;
    try {
      await apiFetch(`/api/shifts/${sh.id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const eligibleStaff = staffPool.filter(
    (u) => u.booth_id === form.booth_id || (user.role === 'admin' && u.role !== 'admin')
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Ca làm việc & Phân công</h1>
          <p className="text-sm text-stone-500">
            {canManage
              ? 'Tạo ca làm việc, assign nhân viên theo ca và theo dõi doanh thu từng ca.'
              : 'Lịch ca làm việc của quầy bạn.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.role === 'admin' && (
            <select
              value={filterBooth}
              onChange={(e) => setFilterBooth(e.target.value)}
              className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="">Tất cả quầy</option>
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
          />
          {canManage && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Tạo ca & Assign NV
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {shifts.map((sh) => (
          <div
            key={sh.id}
            className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-red-600" />
                  <span className="font-extrabold text-stone-900">{sh.shift_name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      sh.status === 'open'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : sh.status === 'closed'
                        ? 'bg-stone-100 text-stone-600'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {sh.status === 'open'
                      ? 'Đang mở'
                      : sh.status === 'closed'
                      ? 'Đã đóng'
                      : 'Đã lên lịch'}
                  </span>
                </div>
                <div className="mt-1 text-xs text-stone-500">
                  {sh.shift_date} • {sh.start_time.slice(0, 5)} – {sh.end_time.slice(0, 5)}
                </div>
                <div className="text-xs font-semibold text-stone-700 mt-0.5">{sh.booth_name}</div>
              </div>

              {canManage && (
                <div className="flex gap-1">
                  <button
                    onClick={() => openEdit(sh)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(sh)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3 rounded-xl bg-stone-50 px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-stone-500">Doanh thu ca ({sh.paid_count} đơn)</span>
              <span className="font-extrabold text-emerald-700 tabular-nums">
                {formatVND(sh.revenue)}
              </span>
            </div>

            <div className="mt-3 pt-3 border-t border-stone-100">
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600 mb-2">
                <Users className="h-3.5 w-3.5 text-stone-400" />
                Nhân viên trực ca ({sh.staff.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sh.staff.length === 0 ? (
                  <span className="text-xs text-stone-400 italic">Chưa phân công</span>
                ) : (
                  sh.staff.map((st) => (
                    <span
                      key={st.id}
                      className="rounded-lg bg-amber-50 border border-amber-200/70 px-2.5 py-1 text-[11px] font-semibold text-amber-900"
                    >
                      {st.full_name}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-stone-900 mb-4">
              {editing ? 'Chỉnh sửa ca & phân công' : 'Tạo ca làm việc mới'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3.5">
              {user.role === 'admin' && !editing && (
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Quầy hàng
                  </label>
                  <select
                    value={form.booth_id}
                    onChange={(e) =>
                      setForm({ ...form, booth_id: Number(e.target.value), staff_ids: [] })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    {booths.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Ngày</label>
                  <input
                    type="date"
                    required
                    value={form.shift_date}
                    onChange={(e) => setForm({ ...form, shift_date: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Tên ca</label>
                  <input
                    required
                    value={form.shift_name}
                    onChange={(e) => setForm({ ...form, shift_name: e.target.value })}
                    placeholder="Ca sáng / Ca chiều / Ca tối"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Bắt đầu</label>
                  <input
                    type="time"
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Kết thúc</label>
                  <input
                    type="time"
                    value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })}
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
                    <option value="scheduled">Đã lên lịch</option>
                    <option value="open">Đang mở</option>
                    <option value="closed">Đã đóng</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-2">
                  Assign nhân viên vào ca
                </label>
                <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-xl border border-stone-200 p-2.5">
                  {eligibleStaff.length === 0 ? (
                    <div className="text-xs text-stone-400">Không có nhân viên thuộc quầy này.</div>
                  ) : (
                    eligibleStaff.map((u) => (
                      <label
                        key={u.id}
                        className="flex items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-stone-50 cursor-pointer text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.staff_ids.includes(u.id)}
                            onChange={() => toggleStaff(u.id)}
                            className="rounded border-stone-300 text-red-600"
                          />
                          <span className="font-semibold text-stone-800">{u.full_name}</span>
                        </span>
                        <span className="text-[11px] text-stone-500">{roleLabel(u.role)}</span>
                      </label>
                    ))
                  )}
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
                  Lưu ca làm việc
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
