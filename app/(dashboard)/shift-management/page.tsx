'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock3, PlusCircle, ReceiptText, WalletCards } from 'lucide-react';

import { closeShift, getShifts, openShiftForCurrentUser } from '@/lib/actions/shift';

type ShiftStatus = 'Open' | 'Closed';

type ShiftRecord = {
  id: string;
  cashier: string;
  branch: string;
  openedAt: string;
  closedAt: string | null;
  openingCash: number;
  expectedCash: number;
  closingCash: number;
  variance: number;
  status: ShiftStatus;
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

export default function ShiftManagementPage() {
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [openingCash, setOpeningCash] = useState('1500');
  const [closingCash, setClosingCash] = useState('0');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const refreshShifts = async () => {
    setLoading(true);
    const result = await getShifts(50);
    if (!result.success || !Array.isArray(result.data)) {
      setMessage(result.error ?? 'Failed to load shifts.');
      setTimeout(() => setMessage(''), 1800);
      setLoading(false);
      return;
    }

    const mapped = (result.data as Array<Record<string, unknown>>).map((row) => {
      const status = String(row.status) === 'open' ? 'Open' : 'Closed';
      const opening = Number(row.opening_cash ?? 0);
      const closing = Number(row.closing_cash ?? 0);
      const expected = opening;
      const variance = status === 'Closed' ? closing - expected : 0;
      return {
        id: String(row.id),
        cashier: String(row.cashier_id ?? 'Cashier'),
        branch: String(row.branch_id ?? 'Main Branch'),
        openedAt: new Date(String(row.opened_at)).toLocaleString(),
        closedAt: row.closed_at ? new Date(String(row.closed_at)).toLocaleString() : null,
        openingCash: opening,
        expectedCash: expected,
        closingCash: closing,
        variance,
        status,
      } satisfies ShiftRecord;
    });

    setShifts(mapped);
    setSelectedId((prev) => prev || mapped[0]?.id || '');
    setLoading(false);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshShifts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const selected = useMemo(() => shifts.find((shift) => shift.id === selectedId) ?? shifts[0] ?? null, [shifts, selectedId]);
  const openShift = useMemo(() => shifts.find((shift) => shift.status === 'Open') ?? null, [shifts]);
  const parsedClosingCash = Number(closingCash || 0);
  const calculatedVariance = selected ? (selected.status === 'Open' ? parsedClosingCash - selected.expectedCash : selected.variance) : 0;

  const totalTodaySales = shifts.reduce((sum, shift) => sum + shift.expectedCash, 0);
  const openCount = shifts.filter((shift) => shift.status === 'Open').length;
  const varianceAlerts = shifts.filter((shift) => Math.abs(shift.variance) > 100).length;

  async function openNewShift() {
    if (openShift) {
      setMessage('Only one active shift is allowed per cashier.');
      setTimeout(() => setMessage(''), 1600);
      return;
    }

    setSaving(true);
    const result = await openShiftForCurrentUser(Number(openingCash || 0));
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to open shift.');
      setTimeout(() => setMessage(''), 1700);
      return;
    }

    setMessage('Shift opened successfully.');
    setTimeout(() => setMessage(''), 1600);
    await refreshShifts();
  }

  async function closeSelectedShift() {
    if (!selected || selected.status !== 'Open') return;
    setSaving(true);
    const result = await closeShift(selected.id, Number(closingCash || 0));
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to close shift.');
      setTimeout(() => setMessage(''), 1700);
      return;
    }

    setMessage('Shift closed and reconciled.');
    setTimeout(() => setMessage(''), 1700);
    await refreshShifts();
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Shift Management</h1>
        <p className="mt-2 text-sm text-slate-500">Enforce open/close controls, reconcile cash drawers, and track variance risk.</p>
      </section>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600">Loading shifts...</div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Open Shifts</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{openCount}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Expected Cash</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{money(totalTodaySales)}</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Variance Alerts</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{varianceAlerts}</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.35fr_1.05fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Shift Register</h2>
            <button
              type="button"
              onClick={openNewShift}
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2f45ff] px-3 text-xs font-semibold text-white disabled:opacity-50"
            >
              <PlusCircle size={14} /> Open Shift
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f8fafe]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Cashier</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Opened</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3">Variance</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((shift) => (
                  <tr key={shift.id} className={`border-t border-slate-100 ${selected?.id === shift.id ? 'bg-[#f1f4ff]' : ''}`} onClick={() => setSelectedId(shift.id)}>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{shift.id.slice(0, 8)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{shift.cashier.slice(0, 8)}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{shift.branch.slice(0, 8)}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{shift.openedAt}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(shift.expectedCash)}</td>
                    <td className={`px-4 py-3 text-sm font-semibold ${shift.variance === 0 ? 'text-slate-700' : shift.variance > 0 ? 'text-blue-700' : 'text-rose-700'}`}>
                      {money(shift.variance)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${shift.status === 'Open' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>
                        {shift.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="space-y-4">
          <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Shift Controls</h3>
            <div className="mt-3 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Selected Shift</p>
                <p className="text-sm font-semibold text-slate-800">{selected?.id.slice(0, 8) ?? '-'}</p>
                <p className="text-xs text-slate-500">
                  {(selected?.cashier ?? '-').slice(0, 8)} • {(selected?.branch ?? '-').slice(0, 8)}
                </p>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Opening Cash</span>
                <input
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Actual Closing Cash</span>
                <input
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                />
              </label>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Expected Cash</p>
                <p className="text-lg font-black text-slate-900">{money(selected?.expectedCash ?? 0)}</p>
                <p className={`mt-1 text-sm font-semibold ${calculatedVariance === 0 ? 'text-emerald-700' : calculatedVariance > 0 ? 'text-blue-700' : 'text-rose-700'}`}>
                  Variance {money(calculatedVariance)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeSelectedShift}
                disabled={!selected || selected.status !== 'Open' || saving}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2f45ff] text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <WalletCards size={14} /> Close Shift
              </button>
            </div>
          </div>

          <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Guidelines</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="inline-flex items-start gap-2">
                <Clock3 size={14} className="mt-0.5 text-slate-500" /> Each cashier must have only one active shift.
              </li>
              <li className="inline-flex items-start gap-2">
                <ReceiptText size={14} className="mt-0.5 text-slate-500" /> Shift close requires reconciliation before handover.
              </li>
              <li className="inline-flex items-start gap-2">
                <AlertTriangle size={14} className="mt-0.5 text-amber-600" /> Variance above ₹100 should be acknowledged by manager.
              </li>
            </ul>
          </div>
        </article>
      </section>

      {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{message}</div> : null}
    </div>
  );
}
