import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  User as UserIcon,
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
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [receiptInitialTab, setReceiptInitialTab] = useState<'bill' | 'qr'>('bill');
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  async function loadInvoices() {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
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
  }, [boothFilter, fromDate, toDate]);

  // Client-side status filtering so status chip counts stay accurate and switching tabs is instant on mobile
  const stats = useMemo(() => {
    let unpaidCount = 0;
    let paidCount = 0;
    let cancelledCount = 0;
    let paidTotal = 0;
    let unpaidTotal = 0;
    for (const inv of invoices) {
      if (inv.status === 'unpaid') {
        unpaidCount++;
        unpaidTotal += inv.total_amount;
      } else if (inv.status === 'paid') {
        paidCount++;
        paidTotal += inv.total_amount;
      } else {
        cancelledCount++;
      }
    }
    return {
      all: invoices.length,
      unpaidCount,
      paidCount,
      cancelledCount,
      paidTotal,
      unpaidTotal,
    };
  }, [invoices]);

  const displayedInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter && inv.status !== statusFilter) return false;
      if (q) {
        const hitCode = inv.invoice_code.toLowerCase().includes(q);
        const hitStaff = inv.staff_name.toLowerCase().includes(q);
        const hitNote = (inv.note || '').toLowerCase().includes(q);
        const hitItem = inv.items.some((it) => it.item_name.toLowerCase().includes(q));
        if (!hitCode && !hitStaff && !hitNote && !hitItem) return false;
      }
      return true;
    });
  }, [invoices, statusFilter, search]);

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

  function openReceipt(inv: Invoice, initialTab: 'bill' | 'qr' = 'bill') {
    setReceiptInitialTab(initialTab);
    setSelectedInvoice(inv);
  }

  const hasAdvancedFilter = Boolean(boothFilter || fromDate || toDate);

  return (
    <div className="space-y-4 md:space-y-5 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold text-stone-900">Hoá đơn bán lẻ</h1>
          <p className="text-xs md:text-sm text-stone-500 hidden sm:block">
            Theo dõi lịch sử hoá đơn. Hoá đơn đã xuất không thể xoá — chỉ thay đổi trạng thái.
          </p>
        </div>
        <button
          onClick={loadInvoices}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100 active:scale-95 transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Quick Summary Cards (great on vertical mobile screens) */}
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'unpaid' ? '' : 'unpaid')}
          className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
            statusFilter === 'unpaid'
              ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200'
              : 'border-stone-200 bg-white'
          }`}
        >
          <div className="text-[11px] font-semibold text-amber-700 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> Chờ TT
          </div>
          <div className="mt-1 text-lg md:text-xl font-extrabold text-amber-700 tabular-nums leading-none">
            {stats.unpaidCount}
          </div>
          <div className="mt-1 text-[10px] md:text-xs font-semibold text-stone-500 tabular-nums truncate">
            {formatVND(stats.unpaidTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'paid' ? '' : 'paid')}
          className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
            statusFilter === 'paid'
              ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200'
              : 'border-stone-200 bg-white'
          }`}
        >
          <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> Đã TT
          </div>
          <div className="mt-1 text-lg md:text-xl font-extrabold text-emerald-700 tabular-nums leading-none">
            {stats.paidCount}
          </div>
          <div className="mt-1 text-[10px] md:text-xs font-semibold text-stone-500 tabular-nums truncate">
            {formatVND(stats.paidTotal)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'cancelled' ? '' : 'cancelled')}
          className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
            statusFilter === 'cancelled'
              ? 'border-red-400 bg-red-50 ring-2 ring-red-200'
              : 'border-stone-200 bg-white'
          }`}
        >
          <div className="text-[11px] font-semibold text-red-600 flex items-center gap-1">
            <Ban className="h-3.5 w-3.5" /> Đã huỷ
          </div>
          <div className="mt-1 text-lg md:text-xl font-extrabold text-red-600 tabular-nums leading-none">
            {stats.cancelledCount}
          </div>
          <div className="mt-1 text-[10px] md:text-xs font-medium text-stone-400 truncate">
            Tổng {stats.all} bill
          </div>
        </button>
      </div>

      {/* Status Quick Filter Pills (Mobile + Desktop) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {(
          [
            ['', `Tất cả (${stats.all})`],
            ['unpaid', `Chưa TT (${stats.unpaidCount})`],
            ['paid', `Đã TT (${stats.paidCount})`],
            ['cancelled', `Đã huỷ (${stats.cancelledCount})`],
          ] as const
        ).map(([val, label]) => {
          const active = statusFilter === val;
          return (
            <button
              key={val}
              onClick={() => setStatusFilter(val)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold border transition cursor-pointer ${
                active
                  ? 'border-stone-900 bg-stone-900 text-white'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Search + Collapsible Advanced Filter (Compact on Mobile) */}
      <div className="rounded-2xl border border-stone-200 bg-white p-3 md:p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadInvoices()}
              placeholder="Tìm mã bill, món ăn, nhân viên..."
              className="w-full rounded-xl border border-stone-200 pl-9 pr-3 py-2.5 text-xs md:text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className={`md:hidden inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold shrink-0 cursor-pointer ${
              hasAdvancedFilter || showMobileFilters
                ? 'border-amber-400 bg-amber-50 text-amber-800'
                : 'border-stone-200 bg-stone-50 text-stone-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Lọc
            {showMobileFilters ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div
          className={`${
            showMobileFilters ? 'grid' : 'hidden md:grid'
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1 border-t border-stone-100 md:border-t-0 md:pt-0`}
        >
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

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-stone-500 shrink-0 w-14">Từ ngày</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-700 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-stone-500 shrink-0 w-14">Đến ngày</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-700 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Data integrity note (compact on mobile) */}
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] md:text-xs text-amber-800">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
        <span>
          Hoá đơn đã xuất không thể xoá khỏi CSDL. Nếu xuất sai, bấm <strong>Huỷ HĐ</strong> để hoàn
          nguyên liệu về kho quầy.
        </span>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* ==================== MOBILE CARD LIST (< md) ==================== */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-white py-10 text-center text-sm text-stone-400">
            Đang tải danh sách bill...
          </div>
        ) : displayedInvoices.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white py-10 text-center text-sm text-stone-400">
            <Filter className="mx-auto h-8 w-8 mb-2 opacity-30" />
            Không có hoá đơn nào phù hợp.
          </div>
        ) : (
          displayedInvoices.map((inv) => {
            const st = invoiceStatusMeta(inv.status);
            const busy = updatingId === inv.id;
            const totalQty = inv.items.reduce((s, it) => s + it.quantity, 0);
            const accentBorder =
              inv.status === 'unpaid'
                ? 'border-l-4 border-l-amber-500'
                : inv.status === 'paid'
                ? 'border-l-4 border-l-emerald-500'
                : 'border-l-4 border-l-red-400 opacity-85';

            return (
              <div
                key={inv.id}
                className={`rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs space-y-3 ${accentBorder}`}
              >
                {/* Top Row: Code + Time + Status Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-stone-900 tracking-tight truncate">
                      {inv.invoice_code}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                      <span>{formatDateTime(inv.created_at)}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-stone-700">
                        {inv.payment_method === 'transfer' ? (
                          <>
                            <QrCode className="h-3 w-3 text-red-600" /> Chuyển khoản
                          </>
                        ) : (
                          <>
                            <Banknote className="h-3 w-3 text-emerald-600" /> Tiền mặt
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${st.cls}`}
                  >
                    {st.label}
                  </span>
                </div>

                {/* Middle Box: Clear Vertical Bill Items */}
                <div
                  onClick={() => openReceipt(inv, 'bill')}
                  className="rounded-xl bg-stone-50 border border-stone-100 p-3 space-y-1.5 active:bg-stone-100 cursor-pointer"
                >
                  {inv.items.map((it, idx) => (
                    <div key={idx} className="flex items-baseline justify-between gap-2 text-xs">
                      <div className="text-stone-800 leading-snug">
                        <span className="inline-block min-w-6 font-extrabold text-red-600">
                          {it.quantity}×
                        </span>
                        <span className="font-semibold">{it.item_name}</span>
                      </div>
                      <span className="shrink-0 font-bold text-stone-700 tabular-nums">
                        {formatVND(it.subtotal)}
                      </span>
                    </div>
                  ))}

                  <div className="pt-2 mt-2 border-t border-dashed border-stone-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-500">
                      Tổng ({totalQty} món)
                    </span>
                    <span className="text-lg font-extrabold text-red-600 tabular-nums">
                      {formatVND(inv.total_amount)}
                    </span>
                  </div>
                </div>

                {/* Meta row: Booth / Staff / Note / Cancel reason */}
                <div className="space-y-1 text-[11px] text-stone-500">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 truncate">
                      <UserIcon className="h-3 w-3 shrink-0" />
                      {inv.staff_name}
                      {inv.shift_name ? ` • ${inv.shift_name}` : ''}
                    </span>
                    <span className="truncate font-medium text-stone-600">{inv.booth_name}</span>
                  </div>
                  {inv.note && (
                    <div className="rounded-lg bg-stone-50 px-2.5 py-1 text-stone-600">
                      Ghi chú: {inv.note}
                    </div>
                  )}
                  {inv.cancel_reason && (
                    <div className="rounded-lg bg-red-50 px-2.5 py-1 text-red-700 font-medium">
                      Lý do huỷ: {inv.cancel_reason}
                    </div>
                  )}
                </div>

                {/* Bottom Thumb-Friendly Action Buttons (min 44px height) */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {inv.status !== 'cancelled' ? (
                    <button
                      onClick={() => openReceipt(inv, 'qr')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white py-2.5 text-xs font-bold text-stone-800 active:bg-stone-100 cursor-pointer"
                    >
                      <QrCode className="h-4 w-4 text-red-600" /> Hiện mã QR
                    </button>
                  ) : (
                    <button
                      onClick={() => openReceipt(inv, 'bill')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2.5 text-xs font-bold text-stone-700 active:bg-stone-100 cursor-pointer"
                    >
                      <Printer className="h-4 w-4" /> Xem bill
                    </button>
                  )}

                  {inv.status === 'unpaid' ? (
                    <button
                      disabled={busy}
                      onClick={() => updateStatus(inv, 'paid')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-xs active:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Đã thanh toán
                    </button>
                  ) : inv.status === 'paid' ? (
                    <button
                      disabled={busy}
                      onClick={() => {
                        setCancelTarget(inv);
                        setCancelReason('');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 active:bg-red-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Ban className="h-4 w-4" /> Huỷ hoá đơn
                    </button>
                  ) : user.role !== 'staff' ? (
                    <button
                      disabled={busy}
                      onClick={() => updateStatus(inv, 'unpaid')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 py-2.5 text-xs font-bold text-stone-700 active:bg-stone-200 disabled:opacity-50 cursor-pointer"
                    >
                      Khôi phục
                    </button>
                  ) : (
                    <div />
                  )}

                  {/* Secondary row when unpaid: show Cancel + View Bill cleanly */}
                  {inv.status === 'unpaid' && (
                    <>
                      <button
                        onClick={() => openReceipt(inv, 'bill')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-semibold text-stone-700 active:bg-stone-200 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" /> Chi tiết / In
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          setCancelTarget(inv);
                          setCancelReason('');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-700 active:bg-red-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Ban className="h-3.5 w-3.5" /> Huỷ hoá đơn
                      </button>
                    </>
                  )}

                  {inv.status === 'paid' && user.role !== 'staff' && (
                    <button
                      disabled={busy}
                      onClick={() => updateStatus(inv, 'unpaid')}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 py-2 text-xs font-semibold text-amber-800 active:bg-amber-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" /> Chuyển về Chưa thanh toán
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ==================== DESKTOP TABLE (>= md) ==================== */}
      <div className="hidden md:block overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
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
              ) : displayedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-stone-400">
                    Chưa có hoá đơn nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                displayedInvoices.map((inv) => {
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
                            onClick={() => openReceipt(inv, 'bill')}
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
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                              title="Chuyển về Chưa thanh toán"
                            >
                              <Clock className="h-3.5 w-3.5" /> Chưa TT
                            </button>
                          )}

                          {inv.status === 'cancelled' && user.role !== 'staff' && (
                            <button
                              disabled={busy}
                              onClick={() => updateStatus(inv, 'unpaid')}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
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

      {/* Cancel Reason Modal (Bottom sheet on mobile, centered on desktop) */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 backdrop-blur-xs">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 sm:p-6 shadow-2xl">
            <h3 className="text-base sm:text-lg font-bold text-stone-900">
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
            <div className="mt-4 grid grid-cols-2 sm:flex sm:justify-end gap-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                onClick={() =>
                  updateStatus(cancelTarget, 'cancelled', cancelReason || 'Xuất sai hoá đơn')
                }
                className="rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                Xác nhận huỷ
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal
        invoice={selectedInvoice}
        initialTab={receiptInitialTab}
        onClose={() => setSelectedInvoice(null)}
        onStatusUpdated={loadInvoices}
      />
    </div>
  );
}
