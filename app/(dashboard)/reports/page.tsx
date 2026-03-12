'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Filter } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { getAnalyticsSnapshot } from '@/lib/actions/analytics';

type ReportsData = {
  summary: { revenue: number; orders: number; gst: number; profit: number };
  revenueByHour: Array<{ time: string; value: number }>;
  paymentMix: Array<{ name: string; value: number; color: string }>;
  branchPerformance: Array<{ branch: string; sales: number; margin: number; staff: number }>;
  staffPerformance: Array<{ name: string; bills: number; revenue: number; avgBill: number }>;
};

const emptyData: ReportsData = {
  summary: { revenue: 0, orders: 0, gst: 0, profit: 0 },
  revenueByHour: [],
  paymentMix: [],
  branchPerformance: [],
  staffPerformance: [],
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

type StaffSortField = 'revenue' | 'bills' | 'avgBill';
type StaffSortOrder = 'asc' | 'desc';

export default function ReportsPage() {
  const [period, setPeriod] = useState<'Today' | 'Week' | 'Month'>('Today');
  const [branchFilter, setBranchFilter] = useState('All Branches');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [data, setData] = useState<ReportsData>(emptyData);
  const [staffSortField, setStaffSortField] = useState<StaffSortField>('revenue');
  const [staffSortOrder, setStaffSortOrder] = useState<StaffSortOrder>('desc');
  const isClient = typeof window !== 'undefined';

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const result = await getAnalyticsSnapshot(period, branchFilter);
      if (cancelled) return;

      if (result.success && result.data) {
        const snapshot = result.data as Record<string, unknown>;
        const summary = snapshot.summary as Record<string, unknown> | undefined;
        setData({
          summary: {
            revenue: Number(summary?.revenue ?? 0),
            orders: Number(summary?.orders ?? 0),
            gst: Number(summary?.gst ?? 0),
            profit: Number(summary?.profit ?? 0),
          },
          revenueByHour: ((snapshot.revenueByHour as Array<Record<string, unknown>> | undefined) ?? []).map((row) => ({
            time: String(row.time ?? '00:00'),
            value: Number(row.value ?? 0),
          })),
          paymentMix: ((snapshot.paymentMix as Array<Record<string, unknown>> | undefined) ?? []).map((row) => ({
            name: String(row.name ?? 'Mode'),
            value: Number(row.value ?? 0),
            color: String(row.color ?? '#94a3b8'),
          })),
          branchPerformance: ((snapshot.branchPerformance as Array<Record<string, unknown>> | undefined) ?? []).map((row) => ({
            branch: String(row.branch ?? 'Branch'),
            sales: Number(row.sales ?? 0),
            margin: Number(row.margin ?? 0),
            staff: Number(row.staff ?? 0),
          })),
          staffPerformance: ((snapshot.staffPerformance as Array<Record<string, unknown>> | undefined) ?? []).map((row) => ({
            name: String(row.name ?? 'Staff'),
            bills: Number(row.bills ?? 0),
            revenue: Number(row.revenue ?? 0),
            avgBill: Number(row.avgBill ?? 0),
          })),
        });
      } else if (!result.success) {
        setMessage(result.error ?? 'Failed to load reports.');
      }

      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [period, branchFilter]);

  const branchOptions = ['All Branches', ...data.branchPerformance.map((item) => item.branch)];
  const totalBranchSales = Math.max(1, data.branchPerformance.reduce((sum, row) => sum + row.sales, 0));
  const sortLabelMap: Record<StaffSortField, string> = {
    revenue: 'Revenue',
    bills: 'Bills',
    avgBill: 'Avg Bill',
  };

  const sortedStaffRows = useMemo(() => {
    const rows = [...data.staffPerformance];
    rows.sort((a, b) => {
      const aValue = Number(a[staffSortField] ?? 0);
      const bValue = Number(b[staffSortField] ?? 0);
      return staffSortOrder === 'asc' ? aValue - bValue : bValue - aValue;
    });
    return rows;
  }, [data.staffPerformance, staffSortField, staffSortOrder]);

  function cycleStaffSort() {
    const fields: StaffSortField[] = ['revenue', 'bills', 'avgBill'];
    const currentIndex = fields.indexOf(staffSortField);
    if (currentIndex === -1) {
      setStaffSortField('revenue');
      setStaffSortOrder('desc');
      return;
    }
    if (staffSortOrder === 'desc') {
      setStaffSortOrder('asc');
      return;
    }
    const nextField = fields[(currentIndex + 1) % fields.length];
    setStaffSortField(nextField);
    setStaffSortOrder('desc');
  }

  function escapeCsv(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replaceAll('"', '""')}"`;
    }
    return value;
  }

  function buildCsvContent(): string {
    const lines: string[] = [];
    lines.push('Section,Metric,Value');
    lines.push(`Summary,Revenue,${data.summary.revenue}`);
    lines.push(`Summary,Orders,${data.summary.orders}`);
    lines.push(`Summary,GST,${data.summary.gst}`);
    lines.push(`Summary,Profit,${data.summary.profit}`);
    lines.push('');

    lines.push('RevenueByHour,Time,Value');
    data.revenueByHour.forEach((row) => {
      lines.push(`RevenueByHour,${escapeCsv(row.time)},${row.value}`);
    });
    lines.push('');

    lines.push('PaymentMix,Mode,Percent');
    data.paymentMix.forEach((row) => {
      lines.push(`PaymentMix,${escapeCsv(row.name)},${row.value}`);
    });
    lines.push('');

    lines.push('BranchPerformance,Branch,Sales,Margin,Staff');
    data.branchPerformance.forEach((row) => {
      lines.push(`BranchPerformance,${escapeCsv(row.branch)},${row.sales},${row.margin},${row.staff}`);
    });
    lines.push('');

    lines.push('StaffPerformance,Name,Bills,Revenue,AvgBill');
    sortedStaffRows.forEach((row) => {
      lines.push(`StaffPerformance,${escapeCsv(row.name)},${row.bills},${row.revenue},${row.avgBill}`);
    });

    return lines.join('\n');
  }

  function exportCsv() {
    const csv = buildCsvContent();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `inotech-reports-${period.toLowerCase()}-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Reports &amp; Analytics</h1>
            <p className="mt-2 text-sm text-slate-500">Revenue trends, GST summaries, payment mix, branch and staff performance.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-[#f7f9fd] p-1">
              {(['Today', 'Week', 'Month'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPeriod(value)}
                  className={`h-8 rounded-lg px-3 text-xs font-semibold ${period === value ? 'bg-[#2f45ff] text-white' : 'text-slate-600'}`}
                >
                  {value}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <Download size={14} /> Export
            </button>
          </div>
        </div>
      </section>

      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading analytics...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

      <section className="grid gap-4 md:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Sales</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{money(data.summary.revenue)}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Orders</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{data.summary.orders}</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">GST Output</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{money(data.summary.gst)}</p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Profit</p>
          <p className="mt-2 text-5xl leading-none font-black text-emerald-700">{money(data.summary.profit)}</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.45fr_0.95fr]">
        <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Sales Revenue</h2>
          <div className="mt-4 h-[310px]">
            {isClient ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.revenueByHour}>
                  <CartesianGrid vertical={false} stroke="#e6ebf7" />
                  <XAxis dataKey="time" tick={{ fill: '#7a879f', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#7a879f', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => `₹${Math.round(Number(value) / 1000)}k`} />
                  <Tooltip cursor={{ fill: '#f4f7ff' }} formatter={(value) => money(Number(value))} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="#2f45ff" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-xl bg-slate-50" />
            )}
          </div>
        </article>

        <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Payment Breakdown</h2>
          <div className="mt-4 h-[240px]">
            {isClient ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.paymentMix} dataKey="value" cx="50%" cy="50%" innerRadius={62} outerRadius={95} paddingAngle={3}>
                    {data.paymentMix.map((entry, index) => (
                      <Cell key={`${entry.name}-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `${value}%`} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-xl bg-slate-50" />
            )}
          </div>
          <div className="space-y-1.5">
            {data.paymentMix.map((row, index) => (
              <p key={`${row.name}-${index}`} className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-2 text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                  {row.name}
                </span>
                <span className="font-semibold text-slate-800">{row.value}%</span>
              </p>
            ))}
            {data.paymentMix.length === 0 ? <p className="text-sm font-medium text-slate-500">No payment mix data.</p> : null}
          </div>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.35fr_1.05fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Staff Performance</h2>
            <button
              type="button"
              onClick={cycleStaffSort}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <Filter size={13} /> Sort: {sortLabelMap[staffSortField]} {staffSortOrder === 'desc' ? '↓' : '↑'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f8fafe]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-3">Staff</th>
                  <th className="px-4 py-3">Bills</th>
                  <th className="px-4 py-3">Revenue</th>
                  <th className="px-4 py-3">Avg Bill</th>
                </tr>
              </thead>
              <tbody>
                {sortedStaffRows.map((row, index) => (
                  <tr key={`${row.name}-${index}`} className="border-t border-slate-100">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{row.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{row.bills}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(row.revenue)}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{money(row.avgBill)}</td>
                  </tr>
                ))}
                {sortedStaffRows.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={4} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                      No staff performance data.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Branch Performance</h2>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none"
            >
              {branchOptions.map((option, index) => (
                <option key={`${option}-${index}`}>{option}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2.5">
            {data.branchPerformance.map((branch, index) => (
              <div key={`${branch.branch}-${index}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-800">{branch.branch}</p>
                  <p className="text-sm font-bold text-slate-900">{money(branch.sales)}</p>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                  <span>Margin {branch.margin}%</span>
                  <span>Staff {branch.staff}</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                  <div className="h-1.5 rounded-full bg-[#2f45ff]" style={{ width: `${Math.min(100, (branch.sales / totalBranchSales) * 100)}%` }} />
                </div>
              </div>
            ))}
            {data.branchPerformance.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-sm font-medium text-slate-500">
                No branch data in selected period.
              </div>
            ) : null}
          </div>
        </article>
      </section>
    </div>
  );
}
