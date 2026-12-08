import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CalendarClock, ReceiptText, Store, TrendingUp, Users } from 'lucide-react';
import { Booth, RevenueAnalytics, User } from '../types';
import { apiFetch, formatVND, roleLabel } from '../api';
import { useCurrency } from '../currency';

interface Props {
  user: User;
}

export default function AnalyticsPage({ user }: Props) {
  const [groupBy, setGroupBy] = useState<'day' | 'month' | 'year'>('day');
  const [boothId, setBoothId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [booths, setBooths] = useState<Booth[]>([]);
  const [data, setData] = useState<RevenueAnalytics | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'booth' | 'shift' | 'staff' | 'items'>('booth');
  const [loading, setLoading] = useState(true);
  const curr = useCurrency();

  const formatAxisTick = (v: number) => {
    if (curr.currency === 'USD') {
      const usd = v / (curr.vndPerUsd || 25450);
      return usd >= 100 ? `$${Math.round(usd)}` : `$${usd.toFixed(1)}`;
    }
    return `${Math.round(v / 1000)}k`;
  };

  useEffect(() => {
    if (user.role === 'admin') {
      apiFetch<{ booths: Booth[] }>('/api/booths')
        .then((r) => setBooths(r.booths))
        .catch(() => {});
    }
  }, [user.role]);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({ groupBy });
    if (boothId) qs.set('booth_id', boothId);
    if (fromDate) qs.set('from', fromDate);
    if (toDate) qs.set('to', toDate);

    apiFetch<RevenueAnalytics>(`/api/analytics/revenue?${qs.toString()}`)
      .then((res) => setData(res))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [groupBy, boothId, fromDate, toDate]);

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">
            {user.role === 'admin'
              ? 'Tổng hợp Doanh thu toàn chuỗi'
              : `Báo cáo Doanh thu — ${user.booth_name || 'Quầy của tôi'}`}
          </h1>
          <p className="text-sm text-stone-500">
            Phân tích doanh thu theo ngày, tháng, năm — chi tiết từng quầy, từng ca và từng nhân
            viên.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
            {(
              [
                ['day', 'Theo ngày'],
                ['month', 'Theo tháng'],
                ['year', 'Theo năm'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setGroupBy(val)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  groupBy === val
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {user.role === 'admin' && (
            <select
              value={boothId}
              onChange={(e) => setBoothId(e.target.value)}
              className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700"
            >
              <option value="">Toàn bộ chuỗi</option>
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
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Tổng doanh thu (Đã TT)</span>
            <TrendingUp className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {formatVND(s?.total_revenue)}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Hôm nay: <strong className="text-emerald-700">{formatVND(s?.today_revenue)}</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Hoá đơn đã thanh toán</span>
            <ReceiptText className="h-4.5 w-4.5 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {s?.paid_count || 0} đơn
          </div>
          <div className="mt-1 text-xs text-stone-500">
            TB/đơn: <strong>{formatVND(s?.avg_order_value)}</strong> • {s?.total_items_sold || 0} phần
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Chưa thanh toán</span>
            <CalendarClock className="h-4.5 w-4.5 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-600 tabular-nums">
            {formatVND(s?.unpaid_amount)}
          </div>
          <div className="mt-1 text-xs text-stone-500">{s?.unpaid_count || 0} hoá đơn đang chờ</div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Hoá đơn đã huỷ</span>
            <Award className="h-4.5 w-4.5 text-red-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-red-600 tabular-nums">
            {s?.cancelled_count || 0} đơn
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Giá trị huỷ: {formatVND(s?.cancelled_amount)}
          </div>
        </div>
      </div>

      {/* Main Revenue Chart */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Biểu đồ doanh thu theo{' '}
              {groupBy === 'day' ? 'Ngày' : groupBy === 'month' ? 'Tháng' : 'Năm'}
            </h2>
            <p className="text-xs text-stone-500">
              Đơn vị: {curr.currency === 'USD' ? `USD (1 USD = ${curr.vndPerUsd.toLocaleString('vi-VN')}đ)` : 'VNĐ'} (chỉ tính hoá đơn Đã thanh toán)
            </p>
          </div>
        </div>
        <div className="h-72 w-full">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-stone-400">
              Đang tải biểu đồ...
            </div>
          ) : !data?.timeline.length ? (
            <div className="flex h-full items-center justify-center text-sm text-stone-400">
              Chưa có dữ liệu doanh thu trong khoảng thời gian này.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.timeline} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#dc2626" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#dc2626" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="period" tick={{ fontSize: 12 }} stroke="#78716c" />
                <YAxis
                  tick={{ fontSize: 12 }}
                  stroke="#78716c"
                  tickFormatter={formatAxisTick}
                />
                <Tooltip
                  formatter={(value: any) => [formatVND(value), 'Doanh thu']}
                  contentStyle={{ borderRadius: 12, borderColor: '#e7e5e4', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#dc2626"
                  strokeWidth={2.5}
                  fill="url(#revGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Breakdown Tabs: By Booth / By Shift / By Staff / Top Items */}
      <div className="rounded-2xl border border-stone-200 bg-white shadow-2xs overflow-hidden">
        <div className="flex flex-wrap border-b border-stone-200 bg-stone-50 px-4 pt-3 gap-2">
          {[
            { id: 'booth', label: 'Theo từng quầy', icon: Store },
            { id: 'shift', label: 'Theo từng ca', icon: CalendarClock },
            { id: 'staff', label: 'Theo từng nhân viên', icon: Users },
            { id: 'items', label: 'Top món bán chạy', icon: Award },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveSubTab(t.id as any)}
                className={`inline-flex items-center gap-2 rounded-t-xl px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-red-600 bg-white text-red-600'
                    : 'border-transparent text-stone-600 hover:text-stone-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {activeSubTab === 'booth' && (
            <div className="grid lg:grid-cols-2 gap-6 items-center">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.byBooth || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                    <XAxis dataKey="booth_name" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={formatAxisTick} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: any) => [formatVND(v), 'Doanh thu']} />
                    <Bar dataKey="revenue" fill="#f59e0b" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-2 text-left">Quầy hàng</th>
                      <th className="py-2 text-center">Đơn TT</th>
                      <th className="py-2 text-center">Huỷ</th>
                      <th className="py-2 text-right">Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {(data?.byBooth || []).map((b) => (
                      <tr key={b.booth_id}>
                        <td className="py-2.5 font-semibold text-stone-800">
                          {b.booth_name}
                          <div className="text-[11px] font-normal text-stone-400">{b.address}</div>
                        </td>
                        <td className="py-2.5 text-center tabular-nums">{b.paid_count}</td>
                        <td className="py-2.5 text-center text-red-600 tabular-nums">
                          {b.cancelled_count}
                        </td>
                        <td className="py-2.5 text-right font-extrabold text-stone-900 tabular-nums">
                          {formatVND(b.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeSubTab === 'shift' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-2.5 text-left">Ngày</th>
                    <th className="py-2.5 text-left">Ca làm việc</th>
                    <th className="py-2.5 text-left">Quầy</th>
                    <th className="py-2.5 text-center">Đơn Đã TT</th>
                    <th className="py-2.5 text-center">Đơn Huỷ</th>
                    <th className="py-2.5 text-right">Doanh thu ca</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(data?.byShift || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-stone-400">
                        Chưa có doanh thu gắn với ca làm việc.
                      </td>
                    </tr>
                  ) : (
                    (data?.byShift || []).map((sh) => (
                      <tr key={sh.shift_id}>
                        <td className="py-2.5 font-medium text-stone-700">{sh.shift_date}</td>
                        <td className="py-2.5 font-bold text-stone-900">
                          {sh.shift_name}{' '}
                          <span className="font-normal text-stone-400">
                            ({sh.start_time.slice(0, 5)}-{sh.end_time.slice(0, 5)})
                          </span>
                        </td>
                        <td className="py-2.5 text-stone-700">{sh.booth_name}</td>
                        <td className="py-2.5 text-center tabular-nums">{sh.paid_count}</td>
                        <td className="py-2.5 text-center text-red-600 tabular-nums">
                          {sh.cancelled_count}
                        </td>
                        <td className="py-2.5 text-right font-extrabold text-emerald-700 tabular-nums">
                          {formatVND(sh.revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeSubTab === 'staff' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-2.5 text-left">Nhân viên</th>
                    <th className="py-2.5 text-left">Vai trò</th>
                    <th className="py-2.5 text-left">Quầy</th>
                    <th className="py-2.5 text-center">Số đơn TT</th>
                    <th className="py-2.5 text-center">Đơn huỷ</th>
                    <th className="py-2.5 text-right">Doanh thu bán</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(data?.byStaff || []).map((st) => (
                    <tr key={st.staff_id}>
                      <td className="py-2.5 font-bold text-stone-900">
                        {st.staff_name}{' '}
                        <span className="font-normal text-stone-400">(@{st.username})</span>
                      </td>
                      <td className="py-2.5 text-stone-600">{roleLabel(st.role)}</td>
                      <td className="py-2.5 text-stone-600">{st.booth_name || 'Toàn chuỗi'}</td>
                      <td className="py-2.5 text-center tabular-nums">{st.paid_count}</td>
                      <td className="py-2.5 text-center text-red-600 tabular-nums">
                        {st.cancelled_count}
                      </td>
                      <td className="py-2.5 text-right font-extrabold text-stone-900 tabular-nums">
                        {formatVND(st.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeSubTab === 'items' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-2.5 text-left">Tên món</th>
                    <th className="py-2.5 text-center">Số lượng đã bán</th>
                    <th className="py-2.5 text-right">Tổng doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(data?.topItems || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 font-bold text-stone-900">{it.item_name}</td>
                      <td className="py-2.5 text-center font-semibold tabular-nums">
                        {it.total_qty} phần
                      </td>
                      <td className="py-2.5 text-right font-extrabold text-red-600 tabular-nums">
                        {formatVND(it.total_revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
