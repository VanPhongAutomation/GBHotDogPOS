import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Printer, QrCode, X } from 'lucide-react';
import { Invoice, InvoiceQrData } from '../types';
import { apiFetch, formatDateTime, formatVND, invoiceStatusMeta } from '../api';

interface Props {
  invoice: Invoice | null;
  onClose: () => void;
  onStatusUpdated?: () => void;
}

export default function ReceiptModal({ invoice, onClose, onStatusUpdated }: Props) {
  const [qrData, setQrData] = useState<InvoiceQrData | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(invoice?.status || 'unpaid');

  useEffect(() => {
    if (!invoice) {
      setQrData(null);
      return;
    }
    setCurrentStatus(invoice.status);
    if (invoice.status === 'cancelled') {
      setQrData(null);
      return;
    }
    setLoadingQr(true);
    apiFetch<InvoiceQrData>(`/api/invoices/${invoice.id}/qr`)
      .then((res) => setQrData(res))
      .catch(() => setQrData(null))
      .finally(() => setLoadingQr(false));
  }, [invoice?.id, invoice?.status]);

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5 shrink-0">
          <h3 className="font-bold text-stone-800">Hoá đơn & Mã QR thanh toán</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              In hoá đơn
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="p-6 text-sm text-stone-800 overflow-y-auto">
          <div className="text-center border-b border-dashed border-stone-300 pb-4 mb-4">
            <div className="text-xl font-extrabold tracking-tight text-red-600">GB HOTDOG</div>
            <div className="font-semibold text-stone-700 mt-0.5">{invoice.booth_name}</div>
            {invoice.booth_address && (
              <div className="text-xs text-stone-500 mt-0.5">{invoice.booth_address}</div>
            )}
            <div className="mt-2 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold">
              <span className={st.cls.replace(/bg-\S+|border-\S+/g, '')}>{st.label}</span>
            </div>
          </div>

          <div className="space-y-1 text-xs text-stone-600 mb-4">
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
                  <td className="py-2 pr-2 font-medium text-stone-800">{it.item_name}</td>
                  <td className="py-2 text-center tabular-nums">{it.quantity}</td>
                  <td className="py-2 text-right tabular-nums text-stone-600">
                    {formatVND(it.unit_price)}
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums">
                    {formatVND(it.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center justify-between pt-4 text-base font-extrabold">
            <span>TỔNG CỘNG</span>
            <span className="text-red-600 tabular-nums">{formatVND(invoice.total_amount)}</span>
          </div>

          {invoice.note && (
            <div className="mt-3 rounded-lg bg-stone-50 p-2 text-xs text-stone-600">
              Ghi chú: {invoice.note}
            </div>
          )}

          {currentStatus === 'cancelled' && invoice.cancel_reason && (
            <div className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">
              Lý do huỷ: {invoice.cancel_reason}
            </div>
          )}

          {/* VietQR Payment Block */}
          {currentStatus !== 'cancelled' && (
            <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-stone-700 mb-2">
                <QrCode className="h-4 w-4 text-red-600" />
                Quét mã VietQR để chuyển khoản
              </div>

              {loadingQr ? (
                <div className="py-6 text-xs text-stone-400">Đang tạo mã QR...</div>
              ) : qrData?.configured && qrData.qr_data_url ? (
                <div>
                  <img
                    src={qrData.qr_data_url}
                    alt={`VietQR ${invoice.invoice_code}`}
                    className="mx-auto h-48 w-48 rounded-xl border border-stone-200 bg-white p-1.5"
                  />
                  <div className="mt-3 space-y-1 text-xs">
                    <div className="font-bold text-stone-900">{qrData.bank_short_name}</div>
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="font-mono font-extrabold text-stone-900">
                        {qrData.account_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(qrData.account_number || '', 'acc')}
                        className="print:hidden rounded p-1 text-stone-400 hover:bg-stone-200 hover:text-stone-700 cursor-pointer"
                        title="Sao chép số tài khoản"
                      >
                        {copiedField === 'acc' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <div className="text-[11px] font-semibold text-stone-600">
                      {qrData.account_name}
                    </div>
                    <div className="pt-1 text-sm font-extrabold text-red-600 tabular-nums">
                      Số tiền: {formatVND(qrData.amount)}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-stone-600">
                      <span>
                        Nội dung: <strong className="font-mono">{qrData.transfer_content}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(qrData.transfer_content || '', 'desc')}
                        className="print:hidden rounded p-1 text-stone-400 hover:bg-stone-200 hover:text-stone-700 cursor-pointer"
                        title="Sao chép nội dung CK"
                      >
                        {copiedField === 'desc' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-3 text-xs text-stone-500">
                  Chưa cấu hình tài khoản ngân hàng. Admin hãy vào mục{' '}
                  <strong>Ngân hàng & QR</strong> để cài đặt số tài khoản nhận tiền.
                </div>
              )}
            </div>
          )}

          <div className="mt-4 text-center text-xs text-stone-400">
            Cảm ơn quý khách đã thưởng thức GB HotDog!
          </div>
        </div>

        {currentStatus === 'unpaid' && (
          <div className="border-t border-stone-200 bg-stone-50 px-5 py-3 shrink-0">
            <button
              disabled={markingPaid}
              onClick={handleQuickMarkPaid}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {markingPaid ? 'Đang cập nhật...' : 'Xác nhận khách đã thanh toán'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
