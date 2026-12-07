import { useEffect, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  ShoppingCart,
  Store,
  Trash2,
} from 'lucide-react';
import { Booth, Invoice, InvoiceQrData, MenuItem, Shift, User } from '../types';
import { apiFetch, formatVND, todayISO } from '../api';
import ReceiptModal from '../components/ReceiptModal';

interface CartItem {
  menu: MenuItem;
  quantity: number;
}

interface Props {
  user: User;
}

export default function PosPage({ user }: Props) {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [booths, setBooths] = useState<Booth[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [selectedBoothId, setSelectedBoothId] = useState<number>(user.booth_id || 0);
  const [selectedShiftId, setSelectedShiftId] = useState<number>(0);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedInvoice, setIssuedInvoice] = useState<Invoice | null>(null);
  const [draftQr, setDraftQr] = useState<InvoiceQrData | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ items: MenuItem[] }>('/api/menu'),
      apiFetch<{ booths: Booth[] }>('/api/booths'),
    ])
      .then(([mRes, bRes]) => {
        setMenu(mRes.items.filter((x) => x.is_available));
        setBooths(bRes.booths);
        if (user.booth_id) {
          setSelectedBoothId(user.booth_id);
        } else if (bRes.booths.length) {
          const active = bRes.booths.find((b) => b.status === 'active') || bRes.booths[0];
          setSelectedBoothId(active.id);
        }
      })
      .catch((e) => setError(e.message));
  }, [user.booth_id]);

  useEffect(() => {
    if (!selectedBoothId) return;
    apiFetch<{ shifts: Shift[] }>(`/api/shifts?booth_id=${selectedBoothId}&date=${todayISO()}`)
      .then((res) => {
        setShifts(res.shifts);
        const openShift = res.shifts.find((s) => s.status === 'open') || res.shifts[0];
        setSelectedShiftId(openShift ? openShift.id : 0);
      })
      .catch(() => setShifts([]));
  }, [selectedBoothId]);

  function addToCart(item: MenuItem) {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menu.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { menu: item, quantity: 1 }];
    });
  }

  function updateQty(menuId: number, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.menu.id === menuId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  }

  function setExactQty(menuId: number, val: number) {
    if (val <= 0) {
      setCart((prev) => prev.filter((c) => c.menu.id !== menuId));
      return;
    }
    setCart((prev) => prev.map((c) => (c.menu.id === menuId ? { ...c, quantity: val } : c)));
  }

  function removeItem(menuId: number) {
    setCart((prev) => prev.filter((c) => c.menu.id !== menuId));
  }

  const totalAmount = cart.reduce((sum, c) => sum + c.menu.price * c.quantity, 0);
  const totalCount = cart.reduce((sum, c) => sum + c.quantity, 0);

  useEffect(() => {
    if (paymentMethod !== 'transfer' || totalAmount <= 0 || !selectedBoothId) {
      setDraftQr(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      apiFetch<InvoiceQrData>('/api/payments/preview-qr', {
        method: 'POST',
        body: JSON.stringify({
          booth_id: selectedBoothId,
          amount: totalAmount,
          description: 'GBHD THANH TOAN HOTDOG',
        }),
      })
        .then((res) => {
          if (!cancelled) setDraftQr(res);
        })
        .catch(() => {
          if (!cancelled) setDraftQr(null);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [paymentMethod, totalAmount, selectedBoothId]);

  async function issueInvoice(status: 'paid' | 'unpaid') {
    if (!cart.length) {
      setError('Vui lòng chọn ít nhất 1 món trước khi xuất hoá đơn.');
      return;
    }
    if (!selectedBoothId) {
      setError('Vui lòng chọn quầy bán hàng.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ invoice: Invoice }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          booth_id: selectedBoothId,
          shift_id: selectedShiftId || null,
          status,
          payment_method: paymentMethod,
          note: note.trim() || null,
          items: cart.map((c) => ({
            menu_item_id: c.menu.id,
            quantity: c.quantity,
          })),
        }),
      });
      setCart([]);
      setNote('');
      setIssuedInvoice(res.invoice);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-full">
      {/* Left: Menu Catalog */}
      <div className="flex-1 min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-stone-900">Bán hàng (POS)</h1>
            <p className="text-sm text-stone-500">
              Chọn món vào bill nháp — có thể thêm, sửa, xoá tự do trước khi bấm xuất hoá đơn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs shadow-2xs">
              <Store className="h-4 w-4 text-red-600" />
              {user.role === 'admin' ? (
                <select
                  value={selectedBoothId}
                  onChange={(e) => setSelectedBoothId(Number(e.target.value))}
                  className="bg-transparent font-semibold text-stone-800 focus:outline-none"
                >
                  {booths.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} {b.status === 'closed' ? '(Đang nghỉ)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-semibold text-stone-800">
                  {user.booth_name || 'Chưa gán quầy'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs shadow-2xs">
              <Clock className="h-4 w-4 text-amber-500" />
              <select
                value={selectedShiftId}
                onChange={(e) => setSelectedShiftId(Number(e.target.value))}
                className="bg-transparent font-semibold text-stone-800 focus:outline-none"
              >
                <option value={0}>Không chọn ca</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shift_name} ({s.start_time.slice(0, 5)}-{s.end_time.slice(0, 5)})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {menu.map((item) => {
            const inCart = cart.find((c) => c.menu.id === item.id);
            return (
              <div
                key={item.id}
                onClick={() => addToCart(item)}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition hover:shadow-md cursor-pointer ${
                  inCart ? 'border-amber-400 ring-2 ring-amber-200' : 'border-stone-200'
                }`}
              >
                <div className="relative aspect-4/3 w-full overflow-hidden bg-stone-100">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-stone-400 text-sm">
                      Chưa có ảnh
                    </div>
                  )}
                  <div className="absolute top-3 right-3 rounded-full bg-stone-900/85 px-3 py-1 text-sm font-extrabold text-amber-400 backdrop-blur-xs tabular-nums">
                    {formatVND(item.price)}
                  </div>
                  {inCart && (
                    <div className="absolute top-3 left-3 flex h-7 min-w-7 items-center justify-center rounded-full bg-red-600 px-2 text-xs font-extrabold text-white shadow">
                      x{inCart.quantity}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-bold text-stone-900 group-hover:text-red-600 transition">
                    {item.name}
                  </h3>
                  {item.description && (
                    <p className="mt-1 text-xs text-stone-500 line-clamp-2">{item.description}</p>
                  )}
                  <div className="mt-auto pt-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-stone-400">{item.category}</span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 group-hover:bg-amber-500 group-hover:text-white transition">
                      <Plus className="h-3.5 w-3.5" /> Thêm
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Draft Bill / Order Panel */}
      <div className="w-full lg:w-96 shrink-0">
        <div className="sticky top-0 flex flex-col rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-stone-200 bg-stone-900 px-5 py-4 text-white">
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="h-5 w-5 text-amber-400" />
              <span className="font-bold">Bill nháp hiện tại</span>
            </div>
            <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-extrabold text-stone-950">
              {totalCount} món
            </span>
          </div>

          <div className="max-h-[42vh] overflow-y-auto divide-y divide-stone-100 px-4 py-2">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-sm text-stone-400">
                Nhấn vào món bên trái để thêm vào đơn hàng.
              </div>
            ) : (
              cart.map((c) => (
                <div key={c.menu.id} className="flex items-center gap-3 py-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-stone-900 truncate">{c.menu.name}</div>
                    <div className="text-xs text-stone-500 tabular-nums">
                      {formatVND(c.menu.price)} × {c.quantity} ={' '}
                      <span className="font-semibold text-stone-800">
                        {formatVND(c.menu.price * c.quantity)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => updateQty(c.menu.id, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-200 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={c.quantity}
                      onChange={(e) => setExactQty(c.menu.id, Number(e.target.value))}
                      className="w-10 rounded-lg border border-stone-200 py-1 text-center text-xs font-bold tabular-nums focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      onClick={() => updateQty(c.menu.id, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-200 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => removeItem(c.menu.id)}
                      className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Xoá món khỏi bill nháp"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-stone-200 bg-stone-50/70 p-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                  paymentMethod === 'cash'
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Banknote className="h-4 w-4" /> Tiền mặt
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('transfer')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                  paymentMethod === 'transfer'
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
                }`}
              >
                <QrCode className="h-4 w-4" /> Chuyển khoản
              </button>
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú đơn (vd: ít mù tạt, mang về...)"
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-sm font-semibold text-stone-600">Tổng thanh toán</span>
              <span className="text-2xl font-extrabold text-red-600 tabular-nums">
                {formatVND(totalAmount)}
              </span>
            </div>

            {paymentMethod === 'transfer' && totalAmount > 0 && (
              <div className="rounded-xl border border-amber-200 bg-white p-3 text-center">
                {draftQr?.configured && draftQr.qr_data_url ? (
                  <div className="flex items-center gap-3 text-left">
                    <img
                      src={draftQr.qr_data_url}
                      alt="VietQR thanh toán nhanh"
                      className="h-24 w-24 shrink-0 rounded-lg border border-stone-200 p-1"
                    />
                    <div className="min-w-0 text-[11px] space-y-0.5">
                      <div className="font-extrabold text-stone-900 truncate">
                        {draftQr.bank_short_name}
                      </div>
                      <div className="font-mono font-bold text-stone-800 truncate">
                        {draftQr.account_number}
                      </div>
                      <div className="text-stone-500 truncate">{draftQr.account_name}</div>
                      <div className="font-extrabold text-red-600 tabular-nums">
                        {formatVND(draftQr.amount)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-stone-500">
                    Chưa cấu hình tài khoản ngân hàng (Admin thiết lập tại mục{' '}
                    <strong>Ngân hàng & QR</strong>).
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <button
                disabled={submitting || cart.length === 0}
                onClick={() => issueInvoice('paid')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 py-3 text-sm font-bold text-white shadow-md shadow-red-600/20 hover:from-red-700 hover:to-amber-600 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4.5 w-4.5" />
                Xuất hoá đơn & Đã thanh toán
              </button>
              <button
                disabled={submitting || cart.length === 0}
                onClick={() => issueInvoice('unpaid')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                <ReceiptText className="h-4 w-4" />
                Xuất hoá đơn (Chưa thanh toán)
              </button>
            </div>

            <p className="text-[11px] text-center text-stone-400">
              Lưu ý: Sau khi bấm xuất hoá đơn sẽ không thể xoá khỏi hệ thống, chỉ có thể chuyển
              trạng thái (Chưa TT / Đã TT / Đã huỷ).
            </p>
          </div>
        </div>
      </div>

      <ReceiptModal
        invoice={issuedInvoice}
        initialTab={
          issuedInvoice?.payment_method === 'transfer' && issuedInvoice?.status === 'unpaid'
            ? 'qr'
            : 'bill'
        }
        onClose={() => setIssuedInvoice(null)}
      />
    </div>
  );
}
