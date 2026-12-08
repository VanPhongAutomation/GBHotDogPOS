import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Printer, QrCode, ReceiptText, X } from 'lucide-react';
import { Invoice, InvoiceQrData } from '../types';
import { apiFetch, formatDateTime, formatVND, formatVndOnly, invoiceStatusMeta } from '../api';
import { useCurrency } from '../currency';

interface Props {
  invoice: Invoice | null;
  initialTab?: 'bill' | 'qr';
  onClose: () => void;
  onStatusUpdated?: () => void;
}

export default function ReceiptModal({
  invoice,
  initialTab = 'bill',
  onClose,
  onStatusUpdated,
}: Props) {
  const [qrData, setQrData] = useState<InvoiceQrData | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(invoice?.status || 'unpaid');
  const [viewTab, setViewTab] = useState<'bill' | 'qr'>(initialTab);
  const curr = useCurrency();

  useEffect(() => {
    if (!invoice) {
      setQrData(null);
      return;
    }
    setCurrentStatus(invoice.status);
    setViewTab(invoice.status === 'cancelled' ? 'bill' : initialTab);
    if (invoice.status === 'cancelled') {
      setQrData(null);
      return;
    }
    setLoadingQr(true);
    apiFetch<InvoiceQrData>(`/api/invoices/${invoice.id}/qr`)
      .then((res) => setQrData(res))
      .catch(() => setQrData(null))
      .finally(() => setLoadingQr(false));
  }, [invoice?.id, invoice?.status, initialTab]);

  if (!invoice) return null;
  const st = invoiceStatusMeta(currentStatus);

  function copyText(text: string, field: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  }

  async function handleQuickMarkPaid() {
    if (!invoice) return;
    setMarkingPaid(true);
    try {
      await apiFetch(`/api/invoices/${invoice.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'paid' }),
      });
      setCurrentStatus('paid');
      onStatusUpdated?.();
    } catch (err) {
      console.error(err);
    } finally {
      setMarkingPaid(false);
    }
  }

  const showQrFocus = viewTab === 'qr' && currentStatus !== 'cancelled';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4 backdrop-blur-xs">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-stone-200 px-4 sm:px-5 py-3.5 shrink-0">
          <div className="min-w-0">
            <h3 className="font-extrabold text-stone-900 text-sm sm:text-base truncate">
              {invoice.invoice_code}
            </h3>
            <span
              className={`mt-0.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}
            >
              {st.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>In</span>
            </button>
            <button
              onClick={onClose}
              className="rounded-xl p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs: Check Bill vs Large QR for Customer Scan */}
        {currentStatus !== 'cancelled' && (
          <div className="grid grid-cols-2 gap-1.5 bg-stone-100 p-1.5 mx-4 mt-3 rounded-xl shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => setViewTab('bill')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                viewTab === 'bill'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <ReceiptText className="h-3.5 w-3.5" /> Chi tiết bill
            </button>
            <button
              type="button"
              onClick={() => setViewTab('qr')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                viewTab === 'qr'
                  ? 'bg-red-600 text-white shadow-2xs'
                  : 'text-stone-500 hover:text-stone-800'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" /> Phóng to mã QR
            </button>
          </div>
        )}

        {/* Scrollable Content */}
        <div id="printable-receipt" className="p-5 sm:p-6 text-sm text-stone-800 overflow-y-auto">
          {/* Bill Details Section (always visible when printing or on 'bill' tab) */}
          <div className={showQrFocus ? 'hidden print:block' : 'block'}>
            <div className="text-center border-b border-dashed border-stone-300 pb-3.5 mb-3.5">
              <div className="text-xl font-extrabold tracking-tight text-red-600">GB HOTDOG</div>
              <div className="font-semibold text-stone-700 mt-0.5">{invoice.booth_name}</div>
              {invoice.booth_address && (
                <div className="text-xs text-stone-500 mt-0.5">{invoice.booth_address}</div>
              )}
            </div>

            <div className="space-y-1 text-xs text-stone-600 mb-3.5">
              <div className="flex justify-between">
                <span>Mã hoá đơn:</span>
                <span className="font-bold text-stone-900">{invoice.invoice_code}</span>
              </div>
              <div className="flex justify-between">
                <span>Thời gian:</span>
                <span>{formatDateTime(invoice.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span>Nhân viên:</span>
                <span>{invoice.staff_name}</span>
              </div>
              {invoice.shift_name && (
                <div className="flex justify-between">
                  <span>Ca làm việc:</span>
                  <span>{invoice.shift_name}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Thanh toán:</span>
                <span>{invoice.payment_method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}</span>
              </div>
            </div>

            <table className="w-full text-xs border-t border-b border-dashed border-stone-300 py-2">
              <thead>
                <tr className="text-stone-500 border-b border-stone-200">
                  <th className="py-2 text-left font-semibold">Món</th>
                  <th className="py-2 text-center font-semibold">SL</th>
                  <th className="py-2 text-right font-semibold">Đơn giá</th>
                  <th className="py-2 text-right font-semibold">T.Tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {invoice.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-2 font-semibold text-stone-800">{it.item_name}</td>
                    <td className="py-2.5 text-center font-bold tabular-nums">{it.quantity}</td>
                    <td className="py-2.5 text-right tabular-nums text-stone-500">
                      {formatVND(it.unit_price)}
                    </td>
                    <td className="py-2.5 text-right font-bold tabular-nums">
                      {formatVND(it.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between pt-3.5 text-base font-extrabold">
              <span>TỔNG CỘNG</span>
              <span className="text-xl text-red-600 tabular-nums">
                {formatVND(invoice.total_amount)}
              </span>
            </div>

            {invoice.note && (
              <div className="mt-3 rounded-lg bg-stone-50 p-2.5 text-xs text-stone-600">
                Ghi chú: {invoice.note}
              </div>
            )}

            {currentStatus === 'cancelled' && invoice.cancel_reason && (
              <div className="mt-2 rounded-lg bg-red-50 p-2.5 text-xs text-red-700">
                Lý do huỷ: {invoice.cancel_reason}
              </div>
            )}
          </div>

          {/* VietQR Payment Block (Large centered when in 'qr' focus tab) */}
          {currentStatus !== 'cancelled' && (
            <div
              className={`${
                showQrFocus ? 'mt-0 p-5 border-amber-200 bg-gradient-to-b from-amber-50/50 to-white' : 'mt-4 p-4 border-stone-200 bg-stone-50/70'
              } rounded-2xl border text-center`}
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-stone-700 mb-2">
                <QrCode className="h-4 w-4 text-red-600" />
                Quét mã VietQR để chuyển khoản
              </div>

              {loadingQr ? (
                <div className="py-8 text-xs text-stone-400">Đang tạo mã QR...</div>
              ) : qrData?.configured && qrData.qr_data_url ? (
                <div>
                  <img
                    src={qrData.qr_data_url}
                    alt={`VietQR ${invoice.invoice_code}`}
                    className={`mx-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-2xs ${
                      showQrFocus ? 'h-64 w-64' : 'h-48 w-48'
                    }`}
                  />
                  <div className="mt-3.5 space-y-1 text-xs">
                    <div className="font-bold text-stone-900 text-sm">
                      {qrData.bank_short_name}
                    </div>
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="font-mono font-extrabold text-stone-900 text-sm">
                        {qrData.account_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(qrData.account_number || '', 'acc')}
                        className="print:hidden rounded-lg p-1.5 text-stone-400 hover:bg-stone-200 hover:text-stone-700 cursor-pointer"
                        title="Sao chép số tài khoản"
                      >
                        {copiedField === 'acc' ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <div className="text-xs font-semibold text-stone-600">{qrData.account_name}</div>
                    <div
                      className={`pt-1.5 font-extrabold text-red-600 tabular-nums ${
                        showQrFocus ? 'text-2xl' : 'text-base'
                      }`}
                    >
                      {formatVND(qrData.amount)}
                      {curr.currency === 'USD' && (
                        <span className="ml-1.5 text-xs font-bold text-stone-500">
                          ({formatVndOnly(qrData.amount)})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 text-xs text-stone-600">
                      <span>
                        ND: <strong className="font-mono">{qrData.transfer_content}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(qrData.transfer_content || '', 'desc')}
                        className="print:hidden rounded-lg p-1.5 text-stone-400 hover:bg-stone-200 hover:text-stone-700 cursor-pointer"
                        title="Sao chép nội dung CK"
                      >
                        {copiedField === 'desc' ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-xs text-stone-500">
                  Chưa cấu hình tài khoản ngân hàng. Admin hãy vào mục{' '}
                  <strong>Ngân hàng & QR</strong> để cài đặt số tài khoản nhận tiền.
                </div>
              )}
            </div>
          )}

          <div
            className={`${
              showQrFocus ? 'hidden print:block' : 'block'
            } mt-4 text-center text-xs text-stone-400`}
          >
            Cảm ơn quý khách đã thưởng thức GB HotDog!
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="border-t border-stone-200 bg-stone-50 px-4 py-3 shrink-0 flex gap-2">
          {currentStatus === 'unpaid' && (
            <button
              disabled={markingPaid}
              onClick={handleQuickMarkPaid}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs sm:text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {markingPaid ? 'Đang cập nhật...' : 'Xác nhận Đã thanh toán'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`${
              currentStatus === 'unpaid' ? 'px-4' : 'w-full'
            } rounded-xl border border-stone-300 bg-white py-3 text-xs sm:text-sm font-bold text-stone-700 hover:bg-stone-100 cursor-pointer`}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
