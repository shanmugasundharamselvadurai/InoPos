'use client';

import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

type RevenueBarsChartProps = {
  data?: Array<{ time: string; amount: number }>;
};

export default function RevenueBarsChart({ data }: RevenueBarsChartProps) {
  const chartData = data ?? [];
  if (chartData.length === 0) {
    return <div className="flex h-[280px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm font-medium text-slate-500">No revenue points yet.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <BarChart width={760} height={280} data={chartData} margin={{ top: 14, right: 12, left: 0, bottom: 4 }}>
        <CartesianGrid stroke="#e4e9f5" vertical={false} />
        <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: '#9aa6c3', fontSize: 11 }} />
        <YAxis
          axisLine={false}
          tickLine={false}
          tick={{ fill: '#9aa6c3', fontSize: 11 }}
          tickFormatter={(value) => `$${Math.round(value / 1000)}k`}
        />
        <Tooltip
          formatter={(value) => [`$${Number(value ?? 0).toLocaleString()}`, 'Sales']}
          labelStyle={{ color: '#334155', fontWeight: 600 }}
          contentStyle={{ borderRadius: 10, borderColor: '#d7deef', boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)' }}
        />
        <Bar dataKey="amount" fill="#c9d2f3" radius={[8, 8, 0, 0]} />
      </BarChart>
    </div>
  );
}
