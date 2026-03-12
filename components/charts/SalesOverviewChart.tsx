'use client';

import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Mon', sales: 28 },
  { name: 'Tue', sales: 32 },
  { name: 'Wed', sales: 30 },
  { name: 'Thu', sales: 41 },
  { name: 'Fri', sales: 38 },
  { name: 'Sat', sales: 46 },
  { name: 'Sun', sales: 52 },
];

export default function SalesOverviewChart() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-black text-slate-900">Sales Overview</h3>
      <div className="mt-4 overflow-x-auto">
        <AreaChart width={920} height={240} data={data} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2341ff" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#2341ff" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
          <Tooltip />
          <Area type="monotone" dataKey="sales" stroke="#2341ff" strokeWidth={2.5} fill="url(#salesGradient)" />
        </AreaChart>
      </div>
    </section>
  );
}
