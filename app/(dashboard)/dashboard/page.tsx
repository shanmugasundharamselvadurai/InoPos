'use client';

import { useEffect, useMemo, useState } from 'react';

import RevenueBarsChart from '@/components/charts/RevenueBarsChart';
import TopCategoryDonutChart from '@/components/charts/TopCategoryDonutChart';
import { getAnalyticsSnapshot } from '@/lib/actions/analytics';

type DashboardData = {
  summary: {
    revenue: number;
    orders: number;
    outstandingCredit: number;
    lowStockAlerts: number;
  };
  summaryDeltas: {
    revenuePct: number;
    ordersPct: number;
    outstandingCreditPct: number;
    lowStockAlertsPct: number;
  };
  topCategories: Array<{ name: string; value: number; color: string }>;
  revenueByHour: Array<{ time: string; value: number }>;
  branchPerformance: Array<{ branch: string; sales: number; margin: number; staff: number }>;
  recentTransactions: Array<{ id: string; customer: string; date: string; amount: number; status: 'Paid' | 'Pending' }>;
};

const emptyData: DashboardData = {
  summary: {
    revenue: 0,
    orders: 0,
    outstandingCredit: 0,
    lowStockAlerts: 0,
  },
  summaryDeltas: {
    revenuePct: 0,
    ordersPct: 0,
    outstandingCreditPct: 0,
    lowStockAlertsPct: 0,
  },
  topCategories: [],
  revenueByHour: [],
  branchPerformance: [],
  recentTransactions: [],
};

function money(value: number) {
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function money2(value: number) {
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDelta(value: number): string {
  const rounded = Number(value.toFixed(1));
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `${rounded}%`;
  return '0%';
}

function formatCompactMoney(value: number): string {
  if (value >= 1000) return `$${Math.round(value / 1000)}k`;
  return `$${Math.round(value)}`;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const result = await getAnalyticsSnapshot('Today', 'All Branches');
      if (cancelled) return;

      if (result.success && result.data) {
        const snapshot = result.data as Record<string, unknown>;
        const summary = snapshot.summary as Record<string, unknown> | undefined;
        const summaryDeltas = snapshot.summaryDeltas as Record<string, unknown> | undefined;
        setData({
          summary: {
            revenue: Number(summary?.revenue ?? 0),
            orders: Number(summary?.orders ?? 0),
            outstandingCredit: Number(summary?.outstandingCredit ?? 0),
            lowStockAlerts: Number(summary?.lowStockAlerts ?? 0),
          },
          summaryDeltas: {
            revenuePct: Number(summaryDeltas?.revenuePct ?? 0),
            ordersPct: Number(summaryDeltas?.ordersPct ?? 0),
            outstandingCreditPct: Number(summaryDeltas?.outstandingCreditPct ?? 0),
            lowStockAlertsPct: Number(summaryDeltas?.lowStockAlertsPct ?? 0),
          },
          topCategories: ((snapshot.topCategories as Array<Record<string, unknown>> | undefined) ?? []).map((row) => ({
            name: String(row.name ?? 'Category'),
            value: Number(row.value ?? 0),
            color: String(row.color ?? '#94a3b8'),
          })),
          revenueByHour: ((snapshot.revenueByHour as Array<Record<string, unknown>> | undefined) ?? []).map((row) => ({
            time: String(row.time ?? '00:00'),
            value: Number(row.value ?? 0),
          })),
          branchPerformance:
            ((snapshot.branchPerformance as Array<Record<string, unknown>> | undefined) ?? []).map((row, index) => ({
              branch: String(row.branch ?? `Branch ${index + 1}`),
              sales: Number(row.sales ?? 0),
              margin: Number(row.margin ?? 0),
              staff: Number(row.staff ?? 0),
            })),
          recentTransactions:
            ((snapshot.recentTransactions as Array<Record<string, unknown>> | undefined) ?? []).map((row, index) => ({
              id: String(row.id ?? `#TRX-${String(index + 1).padStart(4, '0')}`),
              customer: String(row.customer ?? 'Walk-in'),
              date: String(row.date ?? ''),
              amount: Number(row.amount ?? 0),
              status: String(row.status ?? 'Paid') === 'Pending' ? 'Pending' : 'Paid',
            })),
        });
      } else if (!result.success) {
        setMessage(result.error ?? 'Failed to load dashboard analytics.');
      }

      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const summaryCards = useMemo(
    () => [
      {
        label: "Today's Sales",
        value: money(data.summary.revenue),
        delta: formatDelta(data.summaryDeltas.revenuePct),
        deltaTone: data.summaryDeltas.revenuePct >= 0 ? ('positive' as const) : ('negative' as const),
        spark: [8, 14, 12, 18, 16, 20],
      },
      {
        label: 'Total Orders',
        value: `${data.summary.orders}`,
        delta: formatDelta(data.summaryDeltas.ordersPct),
        deltaTone: data.summaryDeltas.ordersPct >= 0 ? ('positive' as const) : ('negative' as const),
        spark: [4, 6, 5, 7, 6, 8],
      },
      {
        label: 'Outstanding Credit',
        value: money(data.summary.outstandingCredit),
        delta: formatDelta(data.summaryDeltas.outstandingCreditPct),
        deltaTone: data.summaryDeltas.outstandingCreditPct >= 0 ? ('negative' as const) : ('positive' as const),
        meter: Math.max(0, Math.min(100, Math.round((data.summary.outstandingCredit / Math.max(1, data.summary.revenue || 1)) * 100))),
        note: `${Math.max(0, Math.min(100, Math.round((data.summary.outstandingCredit / Math.max(1, data.summary.revenue || 1)) * 100)))}% of period revenue`,
      },
      {
        label: 'Low Stock Alerts',
        value: `${data.summary.lowStockAlerts}`,
        delta: formatDelta(data.summaryDeltas.lowStockAlertsPct),
        deltaTone: 'neutral' as const,
        note: 'Review Items ->',
      },
    ],
    [data.summary, data.summaryDeltas]
  );

  const totalBranchSales = Math.max(1, data.branchPerformance.reduce((sum, branch) => sum + branch.sales, 0));

  return (
    <div className="space-y-5">
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading dashboard...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

      <section className="grid gap-4 xl:grid-cols-4">
        {summaryCards.map((card, index) => (
          <article key={`${card.label}-${index}`} className="rounded-[24px] border border-[#e2e8f5] bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between">
              <p className="text-[24px] leading-6 font-semibold tracking-tight text-slate-500">{card.label}</p>
              {card.delta ? (
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    card.deltaTone === 'positive'
                      ? 'bg-emerald-100 text-emerald-700'
                      : card.deltaTone === 'negative'
                        ? 'bg-rose-100 text-rose-600'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {card.delta}
                </span>
              ) : (
                <span className="rounded-full border border-rose-200 px-2 py-0.5 text-xs font-bold text-rose-500">!</span>
              )}
            </div>

            <p className={`mt-3 text-5xl leading-none font-black tracking-tight ${index === 3 ? 'text-rose-500' : 'text-slate-900'}`}>{card.value}</p>

            {card.spark ? (
              <div className="mt-4 flex items-end gap-1.5">
                {card.spark.map((v, i) => (
                  <span
                    key={i}
                    className="w-9 rounded-[4px] bg-[#cfd7f5]"
                    style={{
                      height: `${v * 2}px`,
                      background: i >= 3 ? 'linear-gradient(180deg,#8898ff,#2f45ff)' : '#cfd7f5',
                    }}
                  />
                ))}
              </div>
            ) : null}

            {card.meter ? (
              <div className="mt-4">
                <div className="h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-[#ef8f37]" style={{ width: `${card.meter}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">{card.note}</p>
              </div>
            ) : null}

            {!card.spark && !card.meter ? (
              <div className="mt-5">
                <div className="flex -space-x-2">
                  {[0, 1, 2, 3].map((item) => (
                    <span key={item} className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-semibold text-slate-500">
                      {item === 3 ? '+9' : ''}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-sm font-semibold text-[#2f45ff]">{card.note}</p>
              </div>
            ) : null}
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.65fr_0.8fr]">
        <article className="rounded-[24px] border border-[#e2e8f5] bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[34px] leading-none font-black tracking-tight text-slate-900">Sales Revenue</h2>
            <button type="button" className="text-2xl font-bold text-slate-300">...</button>
          </div>
          <RevenueBarsChart data={data.revenueByHour.map((item) => ({ time: item.time, amount: item.value }))} />
        </article>

        <article className="rounded-[24px] border border-[#e2e8f5] bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <h2 className="text-[34px] leading-none font-black tracking-tight text-slate-900">Top Categories</h2>
          <TopCategoryDonutChart data={data.topCategories} totalLabel={formatCompactMoney(data.summary.revenue)} />
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.65fr_0.8fr]">
        <article className="overflow-hidden rounded-[24px] border border-[#e2e8f5] bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Recent Transactions</h3>
            <button type="button" className="text-base font-semibold text-[#2f45ff]">View All</button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f6f8fc]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-5 py-3">Transaction ID</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
            {data.recentTransactions.map((row, index) => (
                  <tr key={`${row.id}-${index}`} className="border-t border-slate-100">
                    <td className="px-5 py-3 text-sm font-semibold text-slate-600">{row.id}</td>
                    <td className="px-5 py-3 text-sm font-semibold text-slate-800">{row.customer}</td>
                    <td className="px-5 py-3 text-sm text-slate-600">{row.date}</td>
                    <td className="px-5 py-3 text-sm font-semibold text-slate-800">{money2(row.amount)}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {data.recentTransactions.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={5} className="px-5 py-6 text-center text-sm font-medium text-slate-500">
                      No transactions in selected period.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <article className="rounded-[24px] border border-[#e2e8f5] bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <h3 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Branch Performance</h3>
          <div className="mt-5 space-y-4">
            {data.branchPerformance.map((branch, index) => (
              <div key={`${branch.branch}-${index}`} className="rounded-2xl bg-[#f7f9fe] p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-lg font-bold text-slate-800">{branch.branch}</p>
                    <p className="text-xs text-slate-500">Staff {branch.staff} • Margin {branch.margin}%</p>
                  </div>
                  <p className="text-lg font-black text-slate-700">{money(branch.sales)}</p>
                </div>
                <div className="mt-3 h-1.5 rounded-full bg-slate-200">
                  <div className="h-1.5 rounded-full bg-[#2f45ff]" style={{ width: `${Math.min(100, (branch.sales / totalBranchSales) * 100)}%` }} />
                </div>
              </div>
            ))}
            {data.branchPerformance.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm font-medium text-slate-500">
                No branch performance data available.
              </div>
            ) : null}
          </div>
        </article>
      </section>
    </div>
  );
}
