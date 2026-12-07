import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Booth, Invoice, InvoiceStatus, User } from '../types';
import { apiFetch, formatDateTime, formatVND, invoiceStatusMeta } from '../api';
import ReceiptModal from '../components/ReceiptModal';

interface Props {
  user: User;
}

export default function InvoicesPage({ user }: Props) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [booths, setBooths] = useState<Booth[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [boothFilter, setBoothFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  async function loadInvoices() {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (boothFilter) qs.set('booth_id', boothFilter);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      if (search.trim()) qs.set('search', search.trim());

      const res = await apiFetch<{ invoices: Invoice[] }>(`/api/invoices?${qs.toString()}`);
      setInvoices(res.invoices);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user.role === 'admin') {
      apiFetch<{ booths: Booth[] }>('/api/booths')
        .then((r) => setBooths(r.booths))
        .catch(() => {});
    }
  }, [user.role]);

  useEffect(() => {
    loadInvoices();
  }, [statusFilter, boothFilter, fromDate, toDate]);

  async function updateStatus(inv: Invoice, status: InvoiceStatus, reason?: string) {
    setUpdatingId(inv.id);
    setError('');
    try {
      await apiFetch(`/api/invoices/${inv.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, cancel_reason: reason }),
      });
      setCancelTarget(null);
      setCancelReason('');
      await loadInvoices();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Hoá đơn bán lẻ</h1>
          <p className="text-sm text-stone-500">
            Theo dõi lịch sử hoá đơn. Hoá đơn đã xuất không thể xoá — chỉ thay đổi trạng thái.
          </p>
        </div>
        <button
          onClick={loadInvoices}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Làm mới
        </button>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-800">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Quy định bảo toàn dữ liệu:</strong> Mọi hoá đơn đã xuất đều được lưu vĩnh viễn
          trong MySQL. Nếu xuất sai, vui lòng chuyển sang trạng thái <strong>Đã huỷ</strong> (nguyên
          liệu sẽ tự động hoàn lại kho quầy).
        </span>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-2xl border border-stone-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadInvoices()}
            placeholder="Tìm mã HĐ, nhân viên..."
            className="w-full rounded-xl border border-stone-200 pl-9 pr-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-medium text-stone-700 focus:border-amber-500 focus:outline-none"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="unpaid">Chưa thanh toán</option>
          <option value="paid">Đã thanh toán</option>
          <option value="cancelled">Đã huỷ</option>
        </select>

        {user.role === 'admin' && (
          <select
            value={boothFilter}
            onChange={(e) => setBoothFilter(e.target.value)}
            className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-medium text-stone-700 focus:border-amber-500 focus:outline-none"
          >
            <option value="">Tất cả quầy hàng</option>
            {booths.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-700 focus:border-amber-500 focus:outline-none"
          title="Từ ngày"
        />

        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-700 focus:border-amber-500 focus:outline-none"
          title="Đến ngày"
        />
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase tracking-wider">
              <tr>
                <th className="px-3 py-3 font-semibold">Mã hoá đơn</th>
                <th className="px-3 py-3 font-semibold">Thời gian</th>
                <th className="px-3 py-3 font-semibold">Quầy / Ca / NV</th>
                <th className="px-3 py-3 font-semibold">Món đã đặt</th>
                <th className="px-3 py-3 font-semibold text-right">Tổng tiền</th>
                <th className="px-3 py-3 font-semibold text-center">Trạng thái</th>
                <th className="px-3 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-stone-400">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-stone-400">
                    Chưa có hoá đơn nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  const st = invoiceStatusMeta(inv.status);
                  const busy = updatingId === inv.id;
                  return (
                    <tr key={inv.id} className="hover:bg-stone-50/70">
                      <td className="px-3 py-3 font-bold text-stone-900 whitespace-nowrap">
                        <div>{inv.invoice_code}</div>
                        <div className="text-[11px] font-normal text-stone-400">
                          {inv.payment_method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-stone-600 whitespace-nowrap">
                        {formatDateTime(inv.created_at)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-stone-800">{inv.booth_name}</div>
                        <div className="text-[11px] text-stone-500">
                          NV: {inv.staff_name}
                          {inv.shift_name ? ` • ${inv.shift_name}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="space-y-0.5">
                          {inv.items.map((it, idx) => (
                            <div key={idx} className="text-stone-700">
                              <span className="font-bold text-stone-900">{it.quantity}×</span>{' '}
                              {it.item_name}
                            </div>
                          ))}
                        </div>
                        {inv.cancel_reason && (
                          <div className="mt-1 text-[11px] text-red-600">
                            Lý do huỷ: {inv.cancel_reason}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold text-stone-900 tabular-nums whitespace-nowrap">
                        {formatVND(inv.total_amount)}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                        {inv.status_updated_by_name && (
                          <div className="mt-1 text-[10px] text-stone-400">
                            bởi {inv.status_updated_by_name}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedInvoice(inv)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                            title="Xem hoá đơn & mã QR thanh toán"
                          >
                            {inv.status !== 'cancelled' ? (
                              <>
                                <QrCode className="h-3.5 w-3.5 text-red-600" /> QR / In
                              </>
                            ) : (
                              <>
                                <Printer className="h-3.5 w-3.5" /> In
                              </>
                            )}
                          </button>

                          {inv.status === 'unpaid' && (
                            <button
                              disabled={busy}
                              onClick={() => updateStatus(inv, 'paid')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Đã TT
                            </button>
                          )}

                          {inv.status !== 'cancelled' && (
                            <button
                              disabled={busy}
                              onClick={() => {
                                setCancelTarget(inv);
                                setCancelReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" /> Huỷ HĐ
                            </button>
                          )}

                          {inv.status === 'paid' && user.role !== 'staff' && (
                            <button
                              disabled={busy}
                              onClick={() => updateStatus(inv, 'unpaid')}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                              title="Chuyển về Chưa thanh toán"
                            >
                              <Clock className="h-3.5 w-3.5" /> Chưa TT
                            </button>
                          )}

                          {inv.status === 'cancelled' && user.role !== 'staff' && (
                            <button
                              disabled={busy}
                              onClick={() => updateStatus(inv, 'unpaid')}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                            >
                              Khôi phục
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cancel Reason Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-stone-900">
              Huỷ hoá đơn {cancelTarget.invoice_code}
            </h3>
            <p className="mt-1 text-xs text-stone-500">
              Hoá đơn sẽ được đánh dấu <strong>Đã huỷ</strong> (không xoá khỏi CSDL) và hoàn lại
              nguyên liệu về tồn kho quầy.
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Nhập lý do huỷ (vd: nhập nhầm món, khách đổi ý...)"
              className="mt-4 w-full rounded-xl border border-stone-300 p-3 text-sm focus:border-red-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                onClick={() =>
                  updateStatus(cancelTarget, 'cancelled', cancelReason || 'Xuất sai hoá đơn')
                }
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                Xác nhận huỷ hoá đơn
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
        onStatusUpdated={loadInvoices}
      />
    </div>
  );
}
