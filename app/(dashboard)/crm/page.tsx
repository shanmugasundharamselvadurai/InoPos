'use client';

import { useEffect, useMemo, useState } from 'react';
import { Megaphone, Plus, Search, Send, Sparkles, Target } from 'lucide-react';
import { createCrmCampaign, getCrmSnapshot, nudgeAtRiskCustomers, updateCrmCampaignStatus } from '@/lib/actions/crm';

type Customer = {
  id: string;
  name: string;
  segment: 'VIP' | 'Frequent' | 'At Risk' | 'New';
  visits: number;
  spend: number;
  points: number;
  credit: number;
};

type Campaign = {
  id: string;
  title: string;
  audience: string;
  channel: 'WhatsApp' | 'SMS' | 'Email';
  status: 'Draft' | 'Scheduled' | 'Active';
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function segmentTone(segment: Customer['segment']) {
  if (segment === 'VIP') return 'border-violet-200 bg-violet-50 text-violet-700';
  if (segment === 'Frequent') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (segment === 'At Risk') return 'border-rose-200 bg-rose-50 text-rose-700';
  return 'border-emerald-200 bg-emerald-50 text-emerald-700';
}

export default function CrmPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'All' | Customer['segment']>('All');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  function applySnapshot(payload: { customers?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> }) {
    const serverCustomers = (payload.customers ?? []).map((row, index) => ({
      id: String(row.id ?? `c-${index + 1}`),
      name: String(row.name ?? 'Customer'),
      segment:
        String(row.segment ?? 'New') === 'VIP'
          ? 'VIP'
          : String(row.segment ?? 'New') === 'Frequent'
            ? 'Frequent'
            : String(row.segment ?? 'New') === 'At Risk'
              ? 'At Risk'
              : 'New',
      visits: Number(row.visits ?? 0),
      spend: Number(row.spend ?? 0),
      points: Number(row.points ?? 0),
      credit: Number(row.credit ?? 0),
    })) satisfies Customer[];

    const serverCampaigns = (payload.campaigns ?? []).map((row, index) => ({
      id: String(row.id ?? `p-${index + 1}`),
      title: String(row.title ?? 'Campaign'),
      audience: String(row.audience ?? '0 users'),
      channel: String(row.channel ?? 'WhatsApp') === 'SMS' ? 'SMS' : String(row.channel ?? 'WhatsApp') === 'Email' ? 'Email' : 'WhatsApp',
      status:
        String(row.status ?? 'Draft') === 'Active'
          ? 'Active'
          : String(row.status ?? 'Draft') === 'Scheduled'
            ? 'Scheduled'
            : 'Draft',
    })) satisfies Campaign[];

    setCustomers(serverCustomers);
    setCampaigns(serverCampaigns);
    setMessage('');
  }

  useEffect(() => {
    let cancelled = false;

    async function loadSnapshot() {
      setLoading(true);
      const result = await getCrmSnapshot();
      if (cancelled) return;

      if (result.success && result.data) {
        const payload = result.data as { customers?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> };
        applySnapshot(payload);
      } else {
        setMessage(result.error ?? 'Failed to load CRM snapshot from backend.');
      }

      setLoading(false);
    }

    void loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((customer) => {
      const textMatch = q.length === 0 || customer.name.toLowerCase().includes(q);
      const segMatch = segmentFilter === 'All' || customer.segment === segmentFilter;
      return textMatch && segMatch;
    });
  }, [customers, query, segmentFilter]);

  const totalCustomers = customers.length;
  const active30d = customers.filter((customer) => customer.visits >= 8).length;
  const loyaltyMembers = customers.filter((customer) => customer.points > 300).length;
  const creditExposure = customers.reduce((sum, customer) => sum + customer.credit, 0);

  async function launchCampaign(campaignId: string) {
    setSaving(true);
    const result = await updateCrmCampaignStatus(campaignId, 'Active');
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to launch campaign.');
      return;
    }
    const snapshot = await getCrmSnapshot();
    if (snapshot.success && snapshot.data) {
      applySnapshot(snapshot.data as { customers?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
    }
    setMessage('Campaign launched.');
  }

  async function nudgeAtRisk() {
    setSaving(true);
    const result = await nudgeAtRiskCustomers(50);
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to nudge at-risk customers.');
      return;
    }
    const updated = Number((result.data as { updated?: number } | undefined)?.updated ?? 0);
    const snapshot = await getCrmSnapshot();
    if (snapshot.success && snapshot.data) {
      applySnapshot(snapshot.data as { customers?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
    }
    setMessage(updated > 0 ? `At-risk customers nudged: ${updated}` : 'No at-risk customers found.');
  }

  async function createCampaign() {
    setSaving(true);
    const result = await createCrmCampaign({
      title: `New Campaign ${campaigns.length + 1}`,
      channel: 'WhatsApp',
      audience: `${customers.length} users`,
      status: 'Draft',
    });
    setSaving(false);
    if (result.success && result.data) {
      const snapshot = await getCrmSnapshot();
      if (snapshot.success && snapshot.data) {
        applySnapshot(snapshot.data as { customers?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
      }
      setMessage('Campaign created.');
      return;
    }
    setMessage(result.error ?? 'Failed to create campaign.');
  }

  return (
    <div className="space-y-5">
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading CRM snapshot...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">CRM Control Center</h1>
            <p className="mt-2 text-sm text-slate-500">Customer segmentation, campaign flows, loyalty value and credit-risk monitoring.</p>
          </div>
          <button type="button" onClick={() => void createCampaign()} disabled={saving} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:opacity-50">
            <Plus size={15} /> New Campaign
          </button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Customers</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{totalCustomers}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Active 30D</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{active30d}</p>
        </article>
        <article className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700">Loyalty Members</p>
          <p className="mt-2 text-5xl leading-none font-black text-violet-700">{loyaltyMembers}</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Credit Exposure</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{money(creditExposure)}</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.35fr_1.05fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Customer Segments</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                <Search size={15} className="text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search customer..."
                  className="w-[170px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </div>
              <select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value as 'All' | Customer['segment'])}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>VIP</option>
                <option>Frequent</option>
                <option>At Risk</option>
                <option>New</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f8fafe]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Segment</th>
                  <th className="px-4 py-3">Visits</th>
                  <th className="px-4 py-3">Spend</th>
                  <th className="px-4 py-3">Points</th>
                  <th className="px-4 py-3">Credit</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{customer.name}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${segmentTone(customer.segment)}`}>{customer.segment}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{customer.visits}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(customer.spend)}</td>
                    <td className="px-4 py-3 text-sm text-blue-700">{customer.points}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-amber-700">{money(customer.credit)}</td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={6} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                      No customers found for selected filter.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Campaign Manager</h3>
            <div className="mt-3 space-y-2.5">
              {campaigns.map((campaign) => (
                <div key={campaign.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-sm font-semibold text-slate-800">{campaign.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {campaign.audience} • {campaign.channel}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                        campaign.status === 'Active'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : campaign.status === 'Scheduled'
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {campaign.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => void launchCampaign(campaign.id)}
                      disabled={saving}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
                    >
                      Launch
                    </button>
                  </div>
                </div>
              ))}
              {campaigns.length === 0 ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-500">No campaigns found.</div> : null}
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Action Center</h3>
            <div className="mt-3 space-y-2">
              <button type="button" className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700">
                <Megaphone size={14} /> Send Broadcast
              </button>
              <button
                type="button"
                onClick={() => void nudgeAtRisk()}
                disabled={saving}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                <Target size={14} /> Nudge At-Risk (+50 pts)
              </button>
              <button type="button" className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2f45ff] text-xs font-semibold text-white">
                <Send size={14} /> Run Campaign Now
              </button>
            </div>
            <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2f45ff]">
              <Sparkles size={13} /> AI segment suggestions enabled
            </p>
          </article>
        </aside>
      </section>
    </div>
  );
}
