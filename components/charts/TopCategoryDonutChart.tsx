'use client';

import { Cell, Pie, PieChart } from 'recharts';

type TopCategoryDonutChartProps = {
  data?: Array<{ name: string; value: number; color: string }>;
  totalLabel?: string;
};

export default function TopCategoryDonutChart({ data, totalLabel }: TopCategoryDonutChartProps) {
  const chartData = data ?? [];
  if (chartData.length === 0) {
    return (
      <div className="flex h-[340px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-sm font-medium text-slate-500">
        No category breakdown yet.
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <PieChart width={230} height={220}>
        <Pie data={chartData} innerRadius={74} outerRadius={96} dataKey="value" stroke="none">
          {chartData.map((entry, index) => (
            <Cell key={`${entry.name}-${index}`} fill={entry.color} />
          ))}
        </Pie>
      </PieChart>

      <div className="-mt-[132px] text-center">
        <p className="text-sm font-medium text-slate-500">Total</p>
        <p className="text-5xl font-black tracking-tight text-slate-900">{totalLabel ?? '$0'}</p>
      </div>

      <div className="mt-20 w-full space-y-2">
        {chartData.map((item, index) => (
          <div key={`${item.name}-${index}`} className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              <span>{item.name}</span>
            </div>
            <span className="font-semibold text-slate-700">{item.value}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
