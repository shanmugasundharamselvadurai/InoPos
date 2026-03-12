'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Filter, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getAuditEvents } from '@/lib/actions/audit';

type Risk = 'Low' | 'Medium' | 'High';

type LogItem = {
  id: string;
  actor: string;
  action: string;
  module: string;
  branch: string;
  at: string;
  ip: string;
  device: string;
  risk: Risk;
};

function riskTone(risk: Risk) {
  if (risk === 'High') return 'border-rose-200 bg-rose-50 text-rose-700';
  if (risk === 'Medium') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-emerald-200 bg-emerald-50 text-emerald-700';
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | Risk>('All');
  const [moduleFilter, setModuleFilter] = useState<'All' | 'Shift' | 'Integrations' | 'Tax' | 'Inventory' | 'POS' | 'Expenses'>('All');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadLogs() {
      setLoading(true);
      const result = await getAuditEvents(80);
      if (cancelled) return;

      if (result.success && Array.isArray(result.data)) {
        const mapped = (result.data as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id),
          actor: String(row.actor ?? 'System'),
          action: String(row.action ?? 'Event'),
          module: String(row.module ?? 'POS'),
          branch: String(row.branch ?? 'Main'),
          at: String(row.at ?? ''),
          ip: String(row.ip ?? 'N/A'),
          device: String(row.device ?? 'Web'),
          risk: String(row.risk ?? 'Low') === 'High' ? 'High' : String(row.risk ?? 'Low') === 'Medium' ? 'Medium' : 'Low',
        })) satisfies LogItem[];
        setLogs(mapped);
        setMessage('');
      } else if (!result.success) {
        setMessage(result.error ?? 'Failed to load audit logs.');
      }

      setLoading(false);
    }

    void loadLogs();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      const textMatch = q.length === 0 || log.actor.toLowerCase().includes(q) || log.action.toLowerCase().includes(q) || log.id.toLowerCase().includes(q);
      const riskMatch = riskFilter === 'All' || log.risk === riskFilter;
      const moduleMatch = moduleFilter === 'All' || log.module === moduleFilter;
      return textMatch && riskMatch && moduleMatch;
    });
  }, [logs, query, riskFilter, moduleFilter]);

  const highRiskCount = filtered.filter((log) => log.risk === 'High').length;
  const mediumRiskCount = filtered.filter((log) => log.risk === 'Medium').length;
  const lowRiskCount = filtered.filter((log) => log.risk === 'Low').length;

  function exportCsv() {
    if (filtered.length === 0) {
      setMessage('No audit logs available to export.');
      setTimeout(() => setMessage(''), 1400);
      return;
    }

    const header = 'ID,Actor,Action,Module,Branch,Time,IP,Device,Risk\n';
    const body = filtered.map((log) => `${log.id},${log.actor},${log.action},${log.module},${log.branch},${log.at},${log.ip},${log.device},${log.risk}`).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audit-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Audit logs exported.');
    setTimeout(() => setMessage(''), 1400);
  }

  function acknowledgeHighRisk(logId: string) {
    setLogs((prev) => prev.map((log) => (log.id === logId ? { ...log, risk: 'Medium' } : log)));
    setMessage('Risk reclassified after review.');
    setTimeout(() => setMessage(''), 1400);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Audit Logs</h1>
        <p className="mt-2 text-sm text-slate-500">Track actor actions across modules, risk levels, and device-level traceability.</p>
      </section>
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading audit events...</div> : null}

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-rose-700">High Risk</p>
          <p className="mt-2 text-5xl leading-none font-black text-rose-700">{highRiskCount}</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Medium Risk</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{mediumRiskCount}</p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Low Risk</p>
          <p className="mt-2 text-5xl leading-none font-black text-emerald-700">{lowRiskCount}</p>
        </article>
      </section>

      <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Recent Events</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
              <Search size={15} className="text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search logs..."
                className="w-[180px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
              />
            </div>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as 'All' | Risk)}
              className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
            >
              <option>All</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as 'All' | 'Shift' | 'Integrations' | 'Tax' | 'Inventory' | 'POS' | 'Expenses')}
              className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
            >
              <option>All</option>
              <option>Shift</option>
              <option>Integrations</option>
              <option>Tax</option>
              <option>Inventory</option>
              <option>POS</option>
              <option>Expenses</option>
            </select>
            <button type="button" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
              <Filter size={14} /> Filter
            </button>
            <button type="button" onClick={exportCsv} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
              <Download size={14} /> Export
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-[#f8fafe]">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">IP / Device</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((log) => (
                <tr key={log.id} className={`border-t border-slate-100 ${log.risk === 'High' ? 'bg-rose-50/50' : ''}`}>
                  <td className="px-4 py-3">
                    <p className="text-sm font-semibold text-slate-800">{log.id}</p>
                    <p className="text-xs text-slate-500">{log.action}</p>
                    <p className="text-xs text-slate-400">{log.at}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700">{log.actor}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{log.module}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{log.branch}</td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-slate-600">{log.ip}</p>
                    <p className="text-xs text-slate-500">{log.device}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${riskTone(log.risk)}`}>{log.risk}</span>
                  </td>
                  <td className="px-4 py-3">
                    {log.risk === 'High' ? (
                      <button
                        type="button"
                        onClick={() => acknowledgeHighRisk(log.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700"
                      >
                        Review
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <ShieldCheck size={12} /> Safe
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 ? (
                <tr className="border-t border-slate-100">
                  <td colSpan={7} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                    No audit events found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
        <ShieldAlert size={14} className="text-amber-600" /> High-risk actions require manager acknowledgement.
      </div>

      {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{message}</div> : null}
    </div>
  );
}
