 'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, CreditCard, Download, ReceiptText, Sparkles } from 'lucide-react';
import { getBillingHistory, getSubscriptionOverview, switchSubscriptionPlan } from '@/lib/actions/subscription';
import { PLAN_BRANCH_LIMITS, PLAN_STAFF_LIMITS } from '@/lib/data/plan-limits';

type Plan = {
  id: 'starter' | 'growth' | 'pro';
  name: string;
  price: number;
  description: string;
  branchLimit: number;
  staffLimit: number;
  features: string[];
};

type Invoice = {
  id: string;
  date: string;
  amount: number;
  status: 'Paid' | 'Pending';
  method: 'Card' | 'UPI' | 'Bank';
};

const plans: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: 0,
    description: 'Single branch billing for early setup',
    branchLimit: PLAN_BRANCH_LIMITS.starter,
    staffLimit: PLAN_STAFF_LIMITS.starter,
    features: ['POS billing', 'Basic inventory', 'Daily summary'],
  },
  {
    id: 'growth',
    name: 'Growth',
    price: 999,
    description: 'Multi-branch operations with analytics',
    branchLimit: PLAN_BRANCH_LIMITS.growth,
    staffLimit: PLAN_STAFF_LIMITS.growth,
    features: ['Split payment', 'Credit ledger', 'GST exports', 'Branch dashboard'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 2499,
    description: 'Scale setup with API and advanced automation',
    branchLimit: PLAN_BRANCH_LIMITS.pro,
    staffLimit: PLAN_STAFF_LIMITS.pro,
    features: ['Marketplace integrations', 'Advanced reports', 'Priority support', 'Custom workflows'],
  },
];

function money(value: number) {
  return value === 0 ? '₹0' : `₹${value.toLocaleString('en-IN')}`;
}

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

export default function SubscriptionPage() {
  const [selectedPlanId, setSelectedPlanId] = useState<Plan['id']>('starter');
  const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Yearly'>('Monthly');
  const [autoRenew, setAutoRenew] = useState(true);
  const [renewalDate, setRenewalDate] = useState('');
  const [branchUsage, setBranchUsage] = useState(0);
  const [staffUsage, setStaffUsage] = useState(0);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadOverview() {
      setLoading(true);
      const [overviewResult, invoicesResult] = await Promise.all([getSubscriptionOverview(), getBillingHistory(12)]);
      if (cancelled) return;

      if (overviewResult.success && overviewResult.data) {
        const overview = overviewResult.data as Record<string, unknown>;
        const plan = String(overview.plan ?? 'starter').toLowerCase();
        if (plan === 'starter' || plan === 'growth' || plan === 'pro') {
          setSelectedPlanId(plan as Plan['id']);
        }
        setRenewalDate(String(overview.expiresAt ?? ''));
        setBranchUsage(Number(overview.branchUsage ?? 0));
        setStaffUsage(Number(overview.staffUsage ?? 0));
      } else if (!overviewResult.success) {
        setMessage(overviewResult.error ?? 'Failed to load subscription.');
      }

      if (invoicesResult.success && invoicesResult.data) {
        const rows = (invoicesResult.data as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id ?? ''),
          date: String(row.date ?? new Date().toISOString()),
          amount: Number(row.amount ?? 0),
          status: String(row.status ?? 'Paid') === 'Pending' ? ('Pending' as const) : ('Paid' as const),
          method: normalizeMethod(String(row.method ?? 'Card')),
        }));
        setInvoices(rows);
      } else if (!invoicesResult.success) {
        setMessage(invoicesResult.error ?? 'Failed to load billing history.');
      }

      setLoading(false);
    }

    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedPlan = useMemo(() => plans.find((plan) => plan.id === selectedPlanId) ?? plans[0], [selectedPlanId]);
  const effectivePrice = billingCycle === 'Monthly' ? selectedPlan.price : Math.round(selectedPlan.price * 10.8);
  const nextRenewal = renewalDate || new Date().toISOString().slice(0, 10);
  const branchUsagePercent = Math.min(100, (branchUsage / selectedPlan.branchLimit) * 100);
  const staffUsagePercent = Math.min(100, (staffUsage / selectedPlan.staffLimit) * 100);

  async function switchPlan(planId: Plan['id']) {
    setLoading(true);
    const result = await switchSubscriptionPlan(planId);
    setLoading(false);
    if (!result.success) {
      setMessage(result.error ?? 'Plan switch failed.');
      setTimeout(() => setMessage(''), 2200);
      return;
    }
    setSelectedPlanId(planId);
    setMessage(`Plan switched to ${plans.find((plan) => plan.id === planId)?.name}.`);
    setTimeout(() => setMessage(''), 1600);
  }

  function downloadStatement() {
    if (invoices.length === 0) {
      setMessage('No billing history available to download.');
      setTimeout(() => setMessage(''), 1500);
      return;
    }

    const header = 'Invoice,Date,Amount,Status,Method\n';
    const body = invoices.map((invoice) => `${invoice.id},${invoice.date},${invoice.amount},${invoice.status},${invoice.method}`).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'billing-history.csv';
    link.click();
    URL.revokeObjectURL(url);
    setMessage('Billing statement downloaded.');
    setTimeout(() => setMessage(''), 1500);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Subscription &amp; Billing</h1>
        <p className="mt-2 text-sm text-slate-500">Plan control, usage limits, billing cycle, and invoice reconciliation.</p>
      </section>
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Syncing subscription...</div> : null}

      <section className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const active = plan.id === selectedPlanId;
          return (
            <article key={plan.id} className={`rounded-3xl border p-5 shadow-sm ${active ? 'border-[#2f45ff] bg-[#2f45ff] text-white' : 'border-slate-200 bg-white'}`}>
              <div className="flex items-center justify-between">
                <p className="text-base font-bold tracking-tight">{plan.name}</p>
                {active ? <span className="rounded-full bg-white/20 px-2 py-1 text-[11px] font-semibold uppercase">Current</span> : null}
              </div>
              <p className="mt-2 text-4xl leading-none font-black">{money(plan.price)}</p>
              <p className={`mt-1 text-xs ${active ? 'text-blue-100' : 'text-slate-500'}`}>per month</p>
              <p className={`mt-3 text-sm ${active ? 'text-blue-100' : 'text-slate-600'}`}>{plan.description}</p>
              <ul className="mt-3 space-y-1.5 text-xs">
                {plan.features.map((feature) => (
                  <li key={feature} className={`inline-flex w-full items-center gap-1 ${active ? 'text-white' : 'text-slate-600'}`}>
                    <Check size={13} /> {feature}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => switchPlan(plan.id)}
                disabled={loading}
                className={`mt-4 h-10 w-full rounded-xl text-xs font-semibold ${
                  active ? 'bg-white text-[#2f45ff]' : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                {active ? 'Current Plan' : 'Switch Plan'}
              </button>
            </article>
          );
        })}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        <article className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Current Subscription</h2>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] p-1">
              {(['Monthly', 'Yearly'] as const).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setBillingCycle(cycle)}
                  className={`h-8 rounded-lg px-3 text-xs font-semibold ${billingCycle === cycle ? 'bg-[#2f45ff] text-white' : 'text-slate-600'}`}
                >
                  {cycle}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Plan</p>
              <p className="mt-1 text-2xl font-black text-slate-900">{selectedPlan.name}</p>
              <p className="mt-1 text-sm text-slate-600">{money(effectivePrice)} / {billingCycle.toLowerCase()}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Next Renewal</p>
              <p className="mt-1 text-2xl font-black text-slate-900">{dateLabel(nextRenewal)}</p>
              <div className="mt-2 flex items-center justify-between">
                <p className="text-sm text-slate-600">Auto Renew</p>
                <button
                  type="button"
                  onClick={() => setAutoRenew((prev) => !prev)}
                  className={`h-7 w-12 rounded-full border p-1 transition ${autoRenew ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'}`}
                >
                  <span className={`block h-5 w-5 rounded-full bg-white transition ${autoRenew ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Branch Usage</span>
                <span>
                  {branchUsage}/{selectedPlan.branchLimit}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-[#2f45ff]" style={{ width: `${branchUsagePercent}%` }} />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Staff Seats</span>
                <span>
                  {staffUsage}/{selectedPlan.staffLimit}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-[#2f45ff]" style={{ width: `${staffUsagePercent}%` }} />
              </div>
            </div>
          </div>
        </article>

        <article className="space-y-4">
          <div className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Payment Method</h3>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                <CreditCard size={14} /> Visa **** 2204
              </p>
              <p className="mt-1 text-xs text-slate-500">Expires 09/28 • Default method</p>
            </div>
            <button
              type="button"
              onClick={() => {
                window.location.href = 'mailto:support@inotech.ai?subject=Update%20billing%20card';
              }}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <Sparkles size={14} /> Update Card
            </button>
          </div>

          <div className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Billing Support</h3>
            <p className="mt-2 text-sm text-slate-600">Need invoice corrections or GST-compliant billing exports?</p>
            <button
              type="button"
              onClick={() => {
                window.location.href = 'mailto:support@inotech.ai?subject=Billing%20support%20ticket';
              }}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <ReceiptText size={14} /> Raise Ticket
            </button>
          </div>
        </article>
      </section>

      <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Billing History</h2>
          <button
            type="button"
            onClick={downloadStatement}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <Download size={14} /> Download Statement
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-[#f8fafe]">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 text-sm font-semibold text-slate-800">{invoice.id}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{dateLabel(invoice.date)}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(invoice.amount)}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{invoice.method}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${invoice.status === 'Paid' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                      {invoice.status}
                    </span>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 ? (
                <tr className="border-t border-slate-100">
                  <td colSpan={5} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                    No billing history found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{message}</div> : null}
    </div>
  );
}

function normalizeMethod(value: string): Invoice['method'] {
  if (value === 'UPI') return 'UPI';
  if (value === 'Bank') return 'Bank';
  return 'Card';
}
