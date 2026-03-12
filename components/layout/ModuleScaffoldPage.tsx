import KpiCard from '@/components/cards/KpiCard';
import DataTableShell from '@/components/tables/DataTableShell';

export default function ModuleScaffoldPage({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-black tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <KpiCard label="Total" value="128" hint="Live module metric" />
        <KpiCard label="Active" value="86" hint="Current active items" />
        <KpiCard label="Pending" value="42" hint="Needs review" />
      </section>

      <DataTableShell
        title="Recent Records"
        columns={['Name', 'Status', 'Updated At', 'Owner']}
        rows={[
          ['Record A', 'Active', '10:42 AM', 'Sarah'],
          ['Record B', 'Pending', '10:18 AM', 'Karthik'],
          ['Record C', 'Active', '09:54 AM', 'Jenish'],
          ['Record D', 'Draft', '09:21 AM', 'Aarthi'],
        ]}
      />
    </div>
  );
}
