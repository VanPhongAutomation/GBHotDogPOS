import { useEffect, useState } from 'react';
import { CheckCircle2, Landmark, Pencil, QrCode, RefreshCw, Trash2 } from 'lucide-react';
import { BankSetting, Booth, InvoiceQrData, VietnamBank } from '../types';
import { apiFetch, formatVND } from '../api';

export default function BankSettingsPage() {
  const [banks, setBanks] = useState<VietnamBank[]>([]);
  const [booths, setBooths] = useState<Booth[]>([]);
  const [settings, setSettings] = useState<BankSetting[]>([]);

  const [scopeBoothId, setScopeBoothId] = useState<string>(''); // '' = default chain-wide
  const [bankBin, setBankBin] = useState('970422');
  const [bankShortName, setBankShortName] = useState('MB Bank');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [transferPrefix, setTransferPrefix] = useState('GBHD');
  const [isEnabled, setIsEnabled] = useState(true);

  const [testAmount, setTestAmount] = useState('35000');
  const [previewQr, setPreviewQr] = useState<InvoiceQrData | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadAll() {
    try {
      const [bkRes, bRes, sRes] = await Promise.all([
        apiFetch<{ banks: VietnamBank[] }>('/api/payments/banks'),
        apiFetch<{ booths: Booth[] }>('/api/booths'),
        apiFetch<{ settings: BankSetting[] }>('/api/payments/bank-settings'),
      ]);
      setBanks(bkRes.banks);
      setBooths(bRes.booths);
      setSettings(sRes.settings);

      // Pre-fill form with default chain setting if available and form is empty
      const def = sRes.settings.find((x) => x.scope_key === 'default');
      if (def && !accountNumber) {
        loadSettingIntoForm(def);
      }
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function loadSettingIntoForm(s: BankSetting) {
    setScopeBoothId(s.booth_id ? String(s.booth_id) : '');
    setBankBin(s.bank_bin);
    setBankShortName(s.bank_short_name);
    setAccountNumber(s.account_number);
    setAccountName(s.account_name);
    setTransferPrefix(s.transfer_prefix || 'GBHD');
    setIsEnabled(s.is_enabled);
    setNotice('');
    setError('');
  }

  function handleBankSelect(bin: string) {
    setBankBin(bin);
    const found = banks.find((b) => b.bin === bin);
    if (found) setBankShortName(found.shortName);
  }

  async function handlePreview() {
    if (!bankBin || !accountNumber.trim()) {
      setError('Vui lòng chọn ngân hàng và nhập số tài khoản để xem trước mã QR.');
      return;
    }
    setError('');
    setPreviewing(true);
    try {
      const res = await apiFetch<InvoiceQrData>('/api/payments/preview-qr', {
        method: 'POST',
        body: JSON.stringify({
          bank_bin: bankBin,
          bank_short_name: bankShortName,
          account_number: accountNumber.trim(),
          account_name: accountName.trim() || 'GB HOTDOG',
          transfer_prefix: transferPrefix.trim() || 'GBHD',
          amount: Number(testAmount || 0),
          description: `${transferPrefix.trim() || 'GBHD'} HD202612070001`,
        }),
      });
      setPreviewQr(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPreviewing(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/payments/bank-settings', {
        method: 'PUT',
        body: JSON.stringify({
          booth_id: scopeBoothId ? Number(scopeBoothId) : null,
          bank_bin: bankBin,
          bank_short_name: bankShortName,
          account_number: accountNumber.trim(),
          account_name: accountName.trim(),
          transfer_prefix: transferPrefix.trim() || 'GBHD',
          is_enabled: isEnabled,
        }),
      });
      setNotice(res.message);
      await loadAll();
      await handlePreview();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: BankSetting) {
    const label = s.booth_name ? `quầy "${s.booth_name}"` : 'mặc định toàn chuỗi';
    if (!confirm(`Xoá cấu hình tài khoản ngân hàng của ${label}?`)) return;
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/payments/bank-settings/${s.scope_key}`, { method: 'DELETE' });
      setNotice('Đã xoá cấu hình ngân hàng.');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-stone-900">Cấu hình Ngân hàng & Mã VietQR</h1>
        <p className="text-sm text-stone-500">
          Thiết lập tài khoản ngân hàng nhận tiền (chuẩn VietQR / NAPAS 247). Mỗi hoá đơn sẽ tự động
          tạo mã QR chứa sẵn số tài khoản, số tiền chính xác và mã hoá đơn.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}

      <div className="grid xl:grid-cols-5 gap-6">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-3 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Landmark className="h-5 w-5 text-red-600" />
            Thông tin tài khoản nhận chuyển khoản
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Áp dụng cho phạm vi
            </label>
            <select
              value={scopeBoothId}
              onChange={(e) => {
                const v = e.target.value;
                setScopeBoothId(v);
                const key = v ? `booth_${v}` : 'default';
                const existing = settings.find((s) => s.scope_key === key);
                if (existing) {
                  loadSettingIntoForm(existing);
                }
              }}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold"
            >
              <option value="">Mặc định toàn bộ chuỗi (Tất cả quầy)</option>
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  Tài khoản riêng cho: {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Ngân hàng</label>
              <select
                value={banks.some((b) => b.bin === bankBin) ? bankBin : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') handleBankSelect(e.target.value);
                }}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              >
                {banks.map((b) => (
                  <option key={b.bin} value={b.bin}>
                    {b.shortName} ({b.code}) — {b.bin}
                  </option>
                ))}
                <option value="custom">Khác (tự nhập mã BIN)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Mã BIN ngân hàng (6 số chuẩn NAPAS)
              </label>
              <input
                required
                value={bankBin}
                onChange={(e) => setBankBin(e.target.value)}
                placeholder="VD: 970422"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Số tài khoản ngân hàng
              </label>
              <input
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="VD: 0901234567 hoặc 1903..."
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Tên chủ tài khoản (không dấu, in hoa)
              </label>
              <input
                required
                value={accountName}
                onChange={(e) => setAccountName(e.target.value.toUpperCase())}
                placeholder="VD: NGUYEN VAN A"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm uppercase font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Tiền tố nội dung chuyển khoản
              </label>
              <input
                value={transferPrefix}
                onChange={(e) => setTransferPrefix(e.target.value.toUpperCase())}
                placeholder="VD: GBHD"
                maxLength={20}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono"
              />
              <div className="mt-0.5 text-[11px] text-stone-400">
                Mẫu nội dung: <span className="font-mono">{transferPrefix || 'GBHD'} HD202612070001</span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
              />
              Bật hiển thị mã QR trên hoá đơn
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-red-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu cấu hình tài khoản'}
            </button>
            <button
              type="button"
              disabled={previewing}
              onClick={handlePreview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              {previewing ? 'Đang tạo...' : 'Tạo QR xem trước'}
            </button>
          </div>
        </form>

        {/* Live QR Preview */}
        <div className="xl:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs flex flex-col items-center text-center">
          <div className="w-full flex items-center justify-between mb-3">
            <span className="text-sm font-bold text-stone-900">Xem trước mã VietQR</span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step={5000}
                min={0}
                value={testAmount}
                onChange={(e) => setTestAmount(e.target.value)}
                className="w-24 rounded-lg border border-stone-200 px-2 py-1 text-xs text-right font-bold tabular-nums"
                title="Số tiền thử nghiệm"
              />
              <button
                type="button"
                onClick={handlePreview}
                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer"
                title="Cập nhật QR mẫu"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {previewQr?.configured && previewQr.qr_data_url ? (
            <div className="w-full rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50/50 to-white p-4">
              <img
                src={previewQr.qr_data_url}
                alt="VietQR Preview"
                className="mx-auto h-52 w-52 rounded-xl border border-stone-200 bg-white p-2 shadow-2xs"
              />
              <div className="mt-3 space-y-1 text-xs">
                <div className="font-extrabold text-stone-900 text-sm">
                  {previewQr.bank_short_name} — {previewQr.account_number}
                </div>
                <div className="font-semibold text-stone-600">{previewQr.account_name}</div>
                <div className="text-base font-extrabold text-red-600 tabular-nums pt-1">
                  {formatVND(previewQr.amount)}
                </div>
                <div className="text-[11px] text-stone-500 font-mono">
                  ND: {previewQr.transfer_content}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-stone-400">
              <QrCode className="h-14 w-14 mb-2 opacity-30" />
              <p className="text-xs max-w-xs">
                Nhập số tài khoản và nhấn <strong>Tạo QR xem trước</strong> để thử quét trực tiếp
                bằng app ngân hàng trên điện thoại.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Saved Configurations Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
        <div className="border-b border-stone-200 bg-stone-50 px-5 py-3 text-sm font-bold text-stone-900">
          Danh sách tài khoản ngân hàng đã lưu ({settings.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 text-stone-500">
              <tr>
                <th className="px-4 py-3">Phạm vi</th>
                <th className="px-4 py-3">Ngân hàng (BIN)</th>
                <th className="px-4 py-3">Số tài khoản</th>
                <th className="px-4 py-3">Chủ tài khoản</th>
                <th className="px-4 py-3">Tiền tố ND</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {settings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-400">
                    Chưa cấu hình tài khoản ngân hàng nào. Hãy điền thông tin ở khung trên và bấm
                    Lưu.
                  </td>
                </tr>
              ) : (
                settings.map((s) => (
                  <tr key={s.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-bold text-stone-900">
                      {s.booth_name ? s.booth_name : 'Mặc định toàn chuỗi'}
                    </td>
                    <td className="px-4 py-3 text-stone-700">
                      {s.bank_short_name}{' '}
                      <span className="font-mono text-stone-400">({s.bank_bin})</span>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-stone-900">
                      {s.account_number}
                    </td>
                    <td className="px-4 py-3 font-semibold text-stone-700">{s.account_name}</td>
                    <td className="px-4 py-3 font-mono text-stone-600">{s.transfer_prefix}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          s.is_enabled
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-stone-200 text-stone-500'
                        }`}
                      >
                        {s.is_enabled ? 'Đang bật' : 'Đang tắt'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => loadSettingIntoForm(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Sửa
                        </button>
                        <button
                          onClick={() => handleDelete(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Xoá
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
