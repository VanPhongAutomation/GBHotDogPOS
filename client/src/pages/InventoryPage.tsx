import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  BarChart3,
  Boxes,
  History,
  Plus,
  Trash2,
} from 'lucide-react';
import { Ingredient, InventorySummaryItem, StockTransaction, User } from '../types';
import { apiFetch, formatDateTime, formatNumber, txTypeLabel } from '../api';

interface Props {
  user: User;
}

interface BatchLine {
  ingredient_id: number;
  quantity: string;
  unit_cost: string;
}

export default function InventoryPage({ user }: Props) {
  const [tab, setTab] = useState<'stock' | 'tx' | 'charts'>('stock');
  const [booths, setBooths] = useState<{ id: number; name: string; status: string }[]>([]);
  const [summary, setSummary] = useState<InventorySummaryItem[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Transaction form state
  const [txMode, setTxMode] = useState<string>(
    user.role === 'admin' ? 'import_central' : 'import_booth'
  );
  const [txBoothId, setTxBoothId] = useState<number>(user.booth_id || 0);
  const [txTime, setTxTime] = useState('');
  const [txNote, setTxNote] = useState('');
  const [lines, setLines] = useState<BatchLine[]>([{ ingredient_id: 0, quantity: '', unit_cost: '' }]);
  const [submitting, setSubmitting] = useState(false);

  // History filters
  const [histScope, setHistScope] = useState('all');
  const [histBoothId, setHistBoothId] = useState('');
  const [histIngId, setHistIngId] = useState('');

  // Chart filters & data
  const [chartGroupBy, setChartGroupBy] = useState<'day' | 'month' | 'year'>('day');
  const [chartScope, setChartScope] = useState<'all' | 'central' | 'booth'>('all');
  const [chartBoothId, setChartBoothId] = useState('');
  const [chartIngId, setChartIngId] = useState('');
  const [chartData, setChartData] = useState<{
    timeline: { period: string; total_in: number; total_out: number; net: number }[];
    currentLevels: { id: number; name: string; unit: string; quantity: number }[];
  }>({ timeline: [], currentLevels: [] });

  // Add ingredient modal (Admin)
  const [showAddIng, setShowAddIng] = useState(false);
  const [newIng, setNewIng] = useState({
    name: '',
    unit: 'cái',
    min_stock_central: '50',
    min_stock_booth: '15',
  });

  async function loadCore() {
    try {
      const [sumRes, ingRes] = await Promise.all([
        apiFetch<{ booths: any[]; items: InventorySummaryItem[] }>('/api/inventory/summary'),
        apiFetch<{ ingredients: Ingredient[] }>('/api/inventory/ingredients'),
      ]);
      setBooths(sumRes.booths);
      setSummary(sumRes.items);
      setIngredients(ingRes.ingredients);
      if (!txBoothId && sumRes.booths.length) {
        setTxBoothId(sumRes.booths[0].id);
      }
      if (ingRes.ingredients.length && lines[0]?.ingredient_id === 0) {
        setLines([{ ingredient_id: ingRes.ingredients[0].id, quantity: '', unit_cost: '' }]);
      }
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function loadHistory() {
    try {
      const qs = new URLSearchParams();
      if (histScope !== 'all') qs.set('scope', histScope);
      if (histBoothId) qs.set('booth_id', histBoothId);
      if (histIngId) qs.set('ingredient_id', histIngId);
      const res = await apiFetch<{ transactions: StockTransaction[] }>(
        `/api/inventory/transactions?${qs.toString()}`
      );
      setTransactions(res.transactions);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function loadCharts() {
    try {
      const qs = new URLSearchParams({ groupBy: chartGroupBy, scope: chartScope });
      if (chartBoothId) qs.set('booth_id', chartBoothId);
      if (chartIngId) qs.set('ingredient_id', chartIngId);
      const res = await apiFetch<typeof chartData>(`/api/inventory/charts?${qs.toString()}`);
      setChartData(res);
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadCore();
  }, []);

  useEffect(() => {
    if (tab === 'tx') loadHistory();
  }, [tab, histScope, histBoothId, histIngId]);

  useEffect(() => {
    if (tab === 'charts') loadCharts();
  }, [tab, chartGroupBy, chartScope, chartBoothId, chartIngId]);

  async function handleSubmitTx(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const validItems = lines
      .filter((l) => l.ingredient_id > 0 && Number(l.quantity) > 0)
      .map((l) => ({
        ingredient_id: l.ingredient_id,
        quantity: Number(l.quantity),
        unit_cost: l.unit_cost ? Number(l.unit_cost) : undefined,
      }));

    if (!validItems.length) {
      setError('Vui lòng nhập ít nhất 1 nguyên liệu với số lượng > 0.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/inventory/transactions', {
        method: 'POST',
        body: JSON.stringify({
          mode: txMode,
          booth_id: ['transfer_to_booth', 'import_booth', 'export_booth'].includes(txMode)
            ? user.role === 'manager'
              ? user.booth_id
              : txBoothId
            : null,
          items: validItems,
          note: txNote.trim() || undefined,
          transacted_at: txTime || undefined,
        }),
      });
      setSuccess('Đã ghi nhận phiếu nhập/xuất kho thành công!');
      setTxNote('');
      setLines([{ ingredient_id: ingredients[0]?.id || 0, quantity: '', unit_cost: '' }]);
      await Promise.all([loadCore(), loadHistory()]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddIngredient(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/inventory/ingredients', {
        method: 'POST',
        body: JSON.stringify({
          name: newIng.name,
          unit: newIng.unit,
          min_stock_central: Number(newIng.min_stock_central),
          min_stock_booth: Number(newIng.min_stock_booth),
        }),
      });
      setShowAddIng(false);
      setNewIng({ name: '', unit: 'cái', min_stock_central: '50', min_stock_booth: '15' });
      await loadCore();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const needsBoothSelector =
    user.role === 'admin' && ['transfer_to_booth', 'import_booth', 'export_booth'].includes(txMode);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Kho & Nguyên liệu</h1>
          <p className="text-sm text-stone-500">
            Tồn kho tổng hợp & theo từng quầy, phiếu nhập/xuất có thời điểm & người thực hiện, biểu
            đồ ngày/tháng/năm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
            <button
              onClick={() => setTab('stock')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'stock' ? 'bg-red-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Boxes className="h-3.5 w-3.5" /> Tồn kho
            </button>
            <button
              onClick={() => setTab('tx')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'tx' ? 'bg-red-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <History className="h-3.5 w-3.5" /> Nhập / Xuất kho
            </button>
            <button
              onClick={() => setTab('charts')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'charts' ? 'bg-red-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" /> Biểu đồ tồn kho
            </button>
          </div>

          {user.role === 'admin' && (
            <button
              onClick={() => setShowAddIng(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-stone-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm nguyên liệu
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
          {success}
        </div>
      )}

      {/* TAB 1: Stock Summary Table */}
      {tab === 'stock' && (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Nguyên liệu</th>
                  <th className="px-4 py-3 font-semibold">ĐVT</th>
                  {user.role === 'admin' && (
                    <th className="px-4 py-3 font-semibold text-right bg-amber-50/60 text-amber-900">
                      Kho tổng
                    </th>
                  )}
                  {booths.map((b) => (
                    <th key={b.id} className="px-4 py-3 font-semibold text-right">
                      {b.name}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-semibold text-right bg-stone-100/80 text-stone-900">
                    Tổng hợp
                  </th>
                  <th className="px-4 py-3 font-semibold text-center">Cảnh báo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {summary.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 text-stone-400">{idx + 1}</td>
                    <td className="px-4 py-3 font-bold text-stone-900">{item.name}</td>
                    <td className="px-4 py-3 text-stone-500">{item.unit}</td>
                    {user.role === 'admin' && (
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums bg-amber-50/30 ${
                          item.is_low_central ? 'text-red-600' : 'text-amber-900'
                        }`}
                      >
                        {formatNumber(item.central_qty)}
                      </td>
                    )}
                    {booths.map((b) => {
                      const q = item.by_booth[b.id] || 0;
                      const isLow = q <= item.min_stock_booth;
                      return (
                        <td
                          key={b.id}
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            isLow ? 'text-red-600' : 'text-stone-700'
                          }`}
                        >
                          {formatNumber(q)}
                        </td>
                      );
                    })}
                    <td className="px-4 py-3 text-right font-extrabold text-stone-900 tabular-nums bg-stone-50/60">
                      {formatNumber(item.total_qty)} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.is_low_central || item.low_booths.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[11px] font-bold text-red-700">
                          <AlertTriangle className="h-3 w-3" /> Sắp hết
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Đủ hàng
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Import / Export / Transfer + History */}
      {tab === 'tx' && (
        <div className="grid xl:grid-cols-5 gap-6">
          {/* Form */}
          <form
            onSubmit={handleSubmitTx}
            className="xl:col-span-2 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-stone-900">Tạo phiếu Nhập / Xuất kho</h2>

            <div className="grid grid-cols-1 gap-2">
              <label className="text-xs font-semibold text-stone-600">Chế độ giao dịch</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {user.role === 'admin' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTxMode('import_central')}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        txMode === 'import_central'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" /> Nhập kho tổng
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxMode('transfer_to_booth')}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        txMode === 'transfer_to_booth'
                          ? 'border-amber-500 bg-amber-50 text-amber-800'
                          : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" /> Chuyển Tổng → Quầy
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxMode('export_central')}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        txMode === 'export_central'
                          ? 'border-red-500 bg-red-50 text-red-800'
                          : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <ArrowUpFromLine className="h-3.5 w-3.5" /> Xuất kho tổng
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setTxMode('import_booth')}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    txMode === 'import_booth'
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" /> Nhập hàng quầy
                </button>
                <button
                  type="button"
                  onClick={() => setTxMode('export_booth')}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    txMode === 'export_booth'
                      ? 'border-red-500 bg-red-50 text-red-800'
                      : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <ArrowUpFromLine className="h-3.5 w-3.5" /> Xuất hàng quầy
                </button>
              </div>
            </div>

            {needsBoothSelector && (
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Chọn quầy hàng
                </label>
                <select
                  value={txBoothId}
                  onChange={(e) => setTxBoothId(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold"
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
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Thời điểm nhập/xuất
                </label>
                <input
                  type="datetime-local"
                  value={txTime}
                  onChange={(e) => setTxTime(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                />
                <div className="text-[10px] text-stone-400 mt-0.5">Để trống = thời điểm hiện tại</div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Người thực hiện
                </label>
                <input
                  type="text"
                  disabled
                  value={user.full_name}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-stone-600">
                  Danh sách nguyên liệu
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setLines([
                      ...lines,
                      { ingredient_id: ingredients[0]?.id || 0, quantity: '', unit_cost: '' },
                    ])
                  }
                  className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                >
                  + Thêm dòng
                </button>
              </div>

              {lines.map((line, idx) => {
                const ingObj = ingredients.find((i) => i.id === line.ingredient_id);
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={line.ingredient_id}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx].ingredient_id = Number(e.target.value);
                        setLines(next);
                      }}
                      className="flex-1 rounded-xl border border-stone-300 px-2.5 py-2 text-xs font-medium"
                    >
                      {ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      placeholder={ingObj ? `SL (${ingObj.unit})` : 'SL'}
                      value={line.quantity}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx].quantity = e.target.value;
                        setLines(next);
                      }}
                      className="w-24 rounded-xl border border-stone-300 px-2.5 py-2 text-xs tabular-nums"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Ghi chú</label>
              <input
                type="text"
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                placeholder="VD: Nhập lô mới từ NCC, chuyển hàng ca sáng..."
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Đang lưu...' : 'Xác nhận nhập / xuất kho'}
            </button>
          </form>

          {/* Transaction History */}
          <div className="xl:col-span-3 rounded-2xl border border-stone-200 bg-white shadow-2xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-3">
              <h3 className="text-sm font-bold text-stone-900">Lịch sử Nhập / Xuất kho</h3>
              <div className="flex flex-wrap gap-2">
                {user.role === 'admin' && (
                  <>
                    <select
                      value={histScope}
                      onChange={(e) => {
                        setHistScope(e.target.value);
                        if (e.target.value !== 'booth') setHistBoothId('');
                      }}
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">Tất cả kho</option>
                      <option value="central">Chỉ kho tổng</option>
                      <option value="booth">Theo quầy</option>
                    </select>
                    {histScope === 'booth' && (
                      <select
                        value={histBoothId}
                        onChange={(e) => setHistBoothId(e.target.value)}
                        className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Tất cả quầy</option>
                        {booths.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
                <select
                  value={histIngId}
                  onChange={(e) => setHistIngId(e.target.value)}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Tất cả nguyên liệu</option>
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 text-stone-500">
                  <tr>
                    <th className="px-3.5 py-2.5">Thời điểm</th>
                    <th className="px-3.5 py-2.5">Kho / Quầy</th>
                    <th className="px-3.5 py-2.5">Loại</th>
                    <th className="px-3.5 py-2.5">Nguyên liệu</th>
                    <th className="px-3.5 py-2.5 text-right">SL</th>
                    <th className="px-3.5 py-2.5 text-right">Tồn sau</th>
                    <th className="px-3.5 py-2.5">Người thực hiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-stone-50/70">
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-stone-600">
                        {formatDateTime(t.transacted_at)}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-stone-800 whitespace-nowrap">
                        {t.booth_name || 'Kho tổng'}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            t.direction === 'in'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {txTypeLabel(t.transaction_type)}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-bold text-stone-900">
                        {t.ingredient_name}
                        {t.note && (
                          <div className="text-[10px] font-normal text-stone-400">{t.note}</div>
                        )}
                      </td>
                      <td
                        className={`px-3.5 py-2.5 text-right font-extrabold tabular-nums whitespace-nowrap ${
                          t.direction === 'in' ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {t.direction === 'in' ? '+' : '-'}
                        {formatNumber(t.quantity)} {t.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-stone-600">
                        {formatNumber(t.balance_after)}
                      </td>
                      <td className="px-3.5 py-2.5 text-stone-700 whitespace-nowrap">
                        {t.performed_by_name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Inventory Charts (Day / Month / Year) */}
      {tab === 'charts' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-4">
            <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-1">
              {(
                [
                  ['day', 'Theo ngày'],
                  ['month', 'Theo tháng'],
                  ['year', 'Theo năm'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  onClick={() => setChartGroupBy(val)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    chartGroupBy === val ? 'bg-red-600 text-white' : 'text-stone-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {user.role === 'admin' && (
              <>
                <select
                  value={chartScope}
                  onChange={(e) => {
                    const v = e.target.value as any;
                    setChartScope(v);
                    if (v !== 'booth') setChartBoothId('');
                  }}
                  className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">Tổng hợp toàn hệ thống</option>
                  <option value="central">Kho tổng</option>
                  <option value="booth">Theo quầy</option>
                </select>
                {chartScope === 'booth' && (
                  <select
                    value={chartBoothId}
                    onChange={(e) => setChartBoothId(e.target.value)}
                    className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">Tất cả quầy</option>
                    {booths.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
              </>
            )}

            <select
              value={chartIngId}
              onChange={(e) => setChartIngId(e.target.value)}
              className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold"
            >
              <option value="">Tất cả nguyên liệu</option>
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-stone-900 mb-1">
                Biến động Nhập / Xuất theo{' '}
                {chartGroupBy === 'day' ? 'Ngày' : chartGroupBy === 'month' ? 'Tháng' : 'Năm'}
              </h3>
              <p className="text-xs text-stone-500 mb-4">So sánh tổng lượng nhập vào và xuất ra</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData.timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="total_in" name="Tổng nhập" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="total_out" name="Tổng xuất" fill="#ef4444" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-stone-900 mb-1">
                Tồn kho hiện tại theo từng nguyên liệu
              </h3>
              <p className="text-xs text-stone-500 mb-4">Số lượng đang có theo bộ lọc kho hiện tại</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData.currentLevels} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: any, _name: any, props: any) => [
                        `${formatNumber(val)} ${props.payload?.unit || ''}`,
                        'Tồn hiện tại',
                      ]}
                    />
                    <Bar dataKey="quantity" name="Tồn kho" fill="#f59e0b" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Ingredient Modal */}
      {showAddIng && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-stone-900 mb-4">Thêm nguyên liệu mới</h3>
            <form onSubmit={handleAddIngredient} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Tên nguyên liệu
                </label>
                <input
                  required
                  value={newIng.name}
                  onChange={(e) => setNewIng({ ...newIng, name: e.target.value })}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Đơn vị tính</label>
                <input
                  required
                  value={newIng.unit}
                  onChange={(e) => setNewIng({ ...newIng, unit: e.target.value })}
                  placeholder="cái, g, ml, lát, gói..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Cảnh báo kho tổng
                  </label>
                  <input
                    type="number"
                    value={newIng.min_stock_central}
                    onChange={(e) => setNewIng({ ...newIng, min_stock_central: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Cảnh báo tại quầy
                  </label>
                  <input
                    type="number"
                    value={newIng.min_stock_booth}
                    onChange={(e) => setNewIng({ ...newIng, min_stock_booth: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddIng(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Lưu nguyên liệu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
