import { useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, ShieldCheck } from 'lucide-react';
import { Booth, User, UserRole } from '../types';
import { apiFetch, roleLabel } from '../api';

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [booths, setBooths] = useState<Booth[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    password: '1',
    role: 'staff' as UserRole,
    booth_id: '',
    phone: '',
    is_active: true,
  });

  async function loadAll() {
    try {
      const [uRes, bRes] = await Promise.all([
        apiFetch<{ users: User[] }>('/api/users'),
        apiFetch<{ booths: Booth[] }>('/api/booths'),
      ]);
      setUsers(uRes.users);
      setBooths(bRes.booths);
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({
      username: '',
      full_name: '',
      password: '1',
      role: 'staff',
      booth_id: booths[0] ? String(booths[0].id) : '',
      phone: '',
      is_active: true,
    });
    setModalOpen(true);
  }

  function openEdit(u: User) {
    setEditing(u);
    setForm({
      username: u.username,
      full_name: u.full_name,
      password: '',
      role: u.role,
      booth_id: u.booth_id ? String(u.booth_id) : '',
      phone: u.phone || '',
      is_active: Boolean(u.is_active),
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        booth_id: form.role === 'admin' ? null : form.booth_id ? Number(form.booth_id) : null,
      };
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice(`Đã cập nhật tài khoản ${editing.username}.`);
      } else {
        await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`Đã tạo tài khoản ${form.username}.`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleResetPassword(u: User) {
    if (
      !confirm(
        `Reset mật khẩu của "${u.full_name}" (@${u.username}) về mặc định là "1"?\nNgười dùng sẽ được yêu cầu đổi mật khẩu khi đăng nhập lại.`
      )
    ) {
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ message: string }>(`/api/users/${u.id}/reset-password`, {
        method: 'POST',
      });
      setNotice(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Người dùng & Phân quyền</h1>
          <p className="text-sm text-stone-500">
            3 cấp độ: Admin, Quản lý quầy, Nhân viên. Reset mật khẩu về mặc định "1" bất cứ lúc nào.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Tạo tài khoản
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" /> {notice}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Tài khoản</th>
                <th className="px-4 py-3">Họ và tên</th>
                <th className="px-4 py-3">Cấp độ</th>
                <th className="px-4 py-3">Quầy phụ trách</th>
                <th className="px-4 py-3">Điện thoại</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3 font-mono font-bold text-stone-900">@{u.username}</td>
                  <td className="px-4 py-3 font-semibold text-stone-800">
                    {u.full_name}
                    {u.must_change_password && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Chờ đổi MK
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.role === 'admin'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : u.role === 'manager'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-stone-100 text-stone-700 border border-stone-200'
                      }`}
                    >
                      {roleLabel(u.role)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {u.role === 'admin' ? 'Toàn chuỗi' : u.booth_name || 'Chưa gán quầy'}
                  </td>
                  <td className="px-4 py-3 text-stone-500">{u.phone || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        u.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-stone-200 text-stone-500'
                      }`}
                    >
                      {u.is_active ? 'Hoạt động' : 'Đã khoá'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleResetPassword(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                        title='Reset mật khẩu về "1"'
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Reset MK về "1"
                      </button>
                      <button
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Sửa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-stone-900 mb-4">
              {editing ? `Chỉnh sửa @${editing.username}` : 'Tạo tài khoản mới'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3.5">
              {!editing && (
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Tên đăng nhập
                  </label>
                  <input
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="vd: nhanvien3"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Họ và tên</label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              {!editing && (
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Mật khẩu khởi tạo (mặc định: "1")
                  </label>
                  <input
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Vai trò (Cấp độ)
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="staff">Nhân viên</option>
                    <option value="manager">Quản lý quầy</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {form.role !== 'admin' && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      Thuộc quầy
                    </label>
                    <select
                      value={form.booth_id}
                      onChange={(e) => setForm({ ...form, booth_id: e.target.value })}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    >
                      <option value="">-- Chọn quầy --</option>
                      {booths.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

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

              {editing && (
                <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                  Tài khoản đang hoạt động
                </label>
              )}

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
                  {editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
