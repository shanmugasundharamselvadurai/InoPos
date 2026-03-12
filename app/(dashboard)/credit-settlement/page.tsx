'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, PlusCircle, ShieldCheck } from 'lucide-react';
import { getCreditSettlements, getCustomers, settleCustomerCredit } from '@/lib/actions/customer';

type Customer = {
  id: string;
  name: string;
  outstanding: number;
  phone: string;
};

type Settlement = {
  id: string;
  customerId: string;
  date: string;
  amount: number;
  mode: 'Cash' | 'UPI' | 'Card';
  ref: string;
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

export default function CreditSettlementPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('0');
  const [mode, setMode] = useState<'Cash' | 'UPI' | 'Card'>('UPI');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadCreditData(preferredCustomerId?: string) {
    setLoading(true);
    const [customersResult, settlementsResult] = await Promise.all([getCustomers(), getCreditSettlements(undefined, 100)]);

    if (customersResult.success && Array.isArray(customersResult.data)) {
      const mappedCustomers = (customersResult.data as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id),
        name: String(row.name ?? 'Walk-in Customer'),
        outstanding: Number(row.credit_balance ?? 0),
        phone: String(row.phone ?? '+91 00000 00000'),
      }));
      setCustomers(mappedCustomers);
      const nextSelected = preferredCustomerId && mappedCustomers.some((entry) => entry.id === preferredCustomerId) ? preferredCustomerId : mappedCustomers[0]?.id ?? '';
      setCustomerId(nextSelected);
    } else if (!customersResult.success) {
      setMessage(customersResult.error ?? 'Failed to load customers.');
    }

    if (settlementsResult.success && Array.isArray(settlementsResult.data)) {
      const mappedSettlements = (settlementsResult.data as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id),
        customerId: String(row.customer_id),
        date: new Date(String(row.created_at ?? new Date().toISOString())).toISOString().slice(0, 10),
        amount: Number(row.amount ?? 0),
        mode: String(row.payment_mode ?? 'Cash').toUpperCase() === 'UPI' ? 'UPI' : String(row.payment_mode ?? 'Cash').toUpperCase() === 'CARD' ? 'Card' : 'Cash',
        ref: `${String(row.payment_mode ?? 'CASH').toUpperCase()}#${String(row.id).slice(0, 6)}`,
      })) satisfies Settlement[];
      setSettlements(mappedSettlements);
    } else if (!settlementsResult.success) {
      setMessage(settlementsResult.error ?? 'Failed to load settlement history.');
    }

    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      await loadCreditData();
      if (cancelled) return;
    }

    void loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = useMemo(() => customers.find((customer) => customer.id === customerId) ?? customers[0] ?? null, [customers, customerId]);
  const entered = Number(amount || 0);
  const remaining = Math.max(0, Number(selected?.outstanding ?? 0) - Math.max(0, entered));
  const overSettlement = entered > Number(selected?.outstanding ?? 0);
  const totalOutstanding = customers.reduce((sum, customer) => sum + customer.outstanding, 0);
  const todayLabel = new Date().toISOString().slice(0, 10);
  const settledToday = settlements.filter((entry) => entry.date === todayLabel).reduce((sum, entry) => sum + entry.amount, 0);
  const collectionRate = Math.round((settledToday / Math.max(1, totalOutstanding + settledToday)) * 100);

  async function settleCredit() {
    if (entered <= 0) return;
    if (!selected?.id) return;
    if (entered > selected.outstanding) {
      setMessage('Over-settlement blocked: amount exceeds outstanding balance.');
      setTimeout(() => setMessage(''), 1800);
      return;
    }

    setSaving(true);
    const result = await settleCustomerCredit(selected.id, entered, mode);
    setSaving(false);

    if (!result.success && result.error?.toLowerCase().includes('over-settlement')) {
      setMessage(result.error);
      setTimeout(() => setMessage(''), 1800);
      return;
    }

    if (!result.success && result.error) {
      setMessage(result.error);
      setTimeout(() => setMessage(''), 1800);
      return;
    }

    await loadCreditData(selected.id);
    setAmount('0');
    setMessage('Settlement recorded successfully.');
    setTimeout(() => setMessage(''), 1800);
  }

  const selectedHistory = selected ? settlements.filter((entry) => entry.customerId === selected.id) : [];

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Credit Settlement</h1>
        <p className="mt-2 text-sm text-slate-500">Customer due clearance with strict over-settlement protection and traceable history.</p>
      </section>
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading credit data...</div> : null}

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Total Outstanding</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{money(totalOutstanding)}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Settled Today</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{money(settledToday)}</p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Collection Rate</p>
          <p className="mt-2 text-5xl leading-none font-black text-emerald-700">{collectionRate}%</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.05fr_1fr]">
        <article className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Settle Outstanding</h2>
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Customer</span>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
              >
                {customers.length === 0 ? <option value="">No customers</option> : null}
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Settlement Amount</span>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
              />
            </label>

            <div>
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Payment Mode</span>
              <div className="grid grid-cols-3 gap-2">
                {(['Cash', 'UPI', 'Card'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMode(value)}
                    className={`h-10 rounded-xl border text-xs font-semibold ${mode === value ? 'border-[#2f45ff] bg-[#2f45ff] text-white' : 'border-slate-200 bg-white text-slate-700'}`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={settleCredit}
              disabled={saving || !selected}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2f45ff] text-sm font-semibold text-white disabled:opacity-50"
            >
              <CreditCard size={14} /> {saving ? 'Saving...' : 'Confirm Settlement'}
            </button>
          </div>
        </article>

        <article className="space-y-4">
          <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Settlement Preview</h3>
            <div className="mt-3 space-y-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Customer</p>
                <p className="text-sm font-semibold text-slate-800">{selected?.name ?? '-'}</p>
                <p className="text-xs text-slate-500">{selected?.phone ?? '-'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Current Outstanding</p>
                <p className="text-lg font-black text-amber-700">{money(Number(selected?.outstanding ?? 0))}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">After Settlement</p>
                <p className="text-lg font-black text-emerald-700">{money(remaining)}</p>
              </div>
            </div>
            {overSettlement ? (
              <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                <AlertTriangle size={13} /> Entered amount is above outstanding. This will be blocked.
              </p>
            ) : (
              <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <ShieldCheck size={13} /> Over-settlement protection check passed.
              </p>
            )}
          </div>

          <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Settlement History</h3>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <PlusCircle size={12} /> {selectedHistory.length} entries
              </span>
            </div>
            <div className="space-y-2">
              {selectedHistory.length === 0 ? <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">No settlements for selected customer.</div> : null}
              {selectedHistory.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-800">{entry.id}</p>
                    <p className="text-sm font-bold text-emerald-700">{money(entry.amount)}</p>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{entry.date}</span>
                    <span>{entry.mode}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{entry.ref}</p>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>

      {message ? (
        <div className={`rounded-xl px-3 py-2 text-sm font-semibold ${message.includes('blocked') ? 'border border-rose-200 bg-rose-50 text-rose-700' : 'border border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {message}
        </div>
      ) : null}

      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
        <CheckCircle2 size={14} className="text-emerald-600" />
        Settlement actions are atomic and ledger-safe.
      </div>
    </div>
  );
}
