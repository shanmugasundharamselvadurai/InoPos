'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Gift, Megaphone, Plus, Search, Send, Users } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { createReferralCampaign, getReferralsSnapshot, settleReferralReward, toggleReferralCampaign } from '@/lib/actions/referrals';

type ReferralStatus = 'Pending' | 'Joined' | 'Rewarded';

type Referral = {
  id: string;
  referrer: string;
  referralName: string;
  source: 'WhatsApp' | 'SMS' | 'Direct Link';
  date: string;
  purchaseValue: number;
  reward: number;
  status: ReferralStatus;
};

type Campaign = {
  id: string;
  name: string;
  channel: 'WhatsApp' | 'SMS' | 'In-App';
  rewardType: string;
  active: boolean;
  sent: number;
  conversions: number;
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function statusTone(status: ReferralStatus) {
  if (status === 'Rewarded') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (status === 'Joined') return 'bg-blue-100 text-blue-700 border-blue-200';
  return 'bg-amber-100 text-amber-700 border-amber-200';
}

export default function ReferralsPage() {
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ReferralStatus>('All');
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [newCampaign, setNewCampaign] = useState({
    name: '',
    channel: 'WhatsApp' as Campaign['channel'],
    rewardType: '₹150 voucher',
  });

  function applySnapshot(payload: { referrals?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> }) {
    const serverReferrals = (payload.referrals ?? []).map((row, index) => ({
      id: String(row.id ?? `r-${index + 1}`),
      referrer: String(row.referrer ?? 'Customer'),
      referralName: String(row.referralName ?? 'Referral'),
      source:
        String(row.source ?? 'WhatsApp') === 'SMS'
          ? 'SMS'
          : String(row.source ?? 'WhatsApp') === 'Direct Link'
            ? 'Direct Link'
            : 'WhatsApp',
      date: String(row.date ?? new Date().toISOString().slice(0, 10)),
      purchaseValue: Number(row.purchaseValue ?? 0),
      reward: Number(row.reward ?? 0),
      status:
        String(row.status ?? 'Pending') === 'Rewarded'
          ? 'Rewarded'
          : String(row.status ?? 'Pending') === 'Joined'
            ? 'Joined'
            : 'Pending',
    })) satisfies Referral[];

    const serverCampaigns = (payload.campaigns ?? []).map((row, index) => ({
      id: String(row.id ?? `c-${index + 1}`),
      name: String(row.name ?? 'Campaign'),
      channel: String(row.channel ?? 'WhatsApp') === 'SMS' ? 'SMS' : String(row.channel ?? 'WhatsApp') === 'In-App' ? 'In-App' : 'WhatsApp',
      rewardType: String(row.rewardType ?? '₹150 voucher'),
      active: Boolean(row.active ?? false),
      sent: Number(row.sent ?? 0),
      conversions: Number(row.conversions ?? 0),
    })) satisfies Campaign[];

    setReferrals(serverReferrals);
    setCampaigns(serverCampaigns);
    setMessage('');
  }

  useEffect(() => {
    let cancelled = false;

    async function loadReferrals() {
      setLoading(true);
      const result = await getReferralsSnapshot();
      if (cancelled) return;

      if (result.success && result.data) {
        applySnapshot(result.data as { referrals?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
      } else {
        setMessage(result.error ?? 'Failed to load referrals snapshot from backend.');
      }

      setLoading(false);
    }

    void loadReferrals();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredReferrals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return referrals.filter((entry) => {
      const textMatch = q.length === 0 || entry.referrer.toLowerCase().includes(q) || entry.referralName.toLowerCase().includes(q);
      const statusMatch = statusFilter === 'All' || entry.status === statusFilter;
      return textMatch && statusMatch;
    });
  }, [referrals, query, statusFilter]);

  const totalInvites = referrals.length;
  const joined = referrals.filter((entry) => entry.status !== 'Pending').length;
  const rewarded = referrals.filter((entry) => entry.status === 'Rewarded').length;
  const totalRewardPayout = referrals.reduce((sum, entry) => sum + entry.reward, 0);
  const conversion = totalInvites ? Math.round((joined / totalInvites) * 100) : 0;

  async function toggleCampaign(campaignId: string) {
    const current = campaigns.find((item) => item.id === campaignId);
    if (!current) return;
    const nextActive = !current.active;
    setSaving(true);
    const result = await toggleReferralCampaign(campaignId, nextActive);
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to update campaign.');
      return;
    }
    const snapshot = await getReferralsSnapshot();
    if (snapshot.success && snapshot.data) {
      applySnapshot(snapshot.data as { referrals?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
    }
    setMessage('Campaign status updated.');
  }

  async function createCampaign() {
    if (!newCampaign.name.trim()) return;
    setSaving(true);
    const result = await createReferralCampaign({
      name: newCampaign.name.trim(),
      channel: newCampaign.channel,
      rewardType: newCampaign.rewardType,
    });
    setSaving(false);

    if (!result.success) {
      setMessage(result.error ?? 'Failed to create referral campaign.');
      return;
    }

    const snapshot = await getReferralsSnapshot();
    if (snapshot.success && snapshot.data) {
      applySnapshot(snapshot.data as { referrals?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
    }
    setShowCampaignModal(false);
    setNewCampaign({ name: '', channel: 'WhatsApp', rewardType: '₹150 voucher' });
    setMessage('Referral campaign created.');
  }

  async function markRewarded(referralId: string) {
    const entry = referrals.find((row) => row.id === referralId);
    if (!entry) return;
    setSaving(true);
    const result = await settleReferralReward(referralId, entry.reward || 150);
    setSaving(false);
    if (!result.success && result.error) {
      setMessage(result.error);
      return;
    }
    const snapshot = await getReferralsSnapshot();
    if (snapshot.success && snapshot.data) {
      applySnapshot(snapshot.data as { referrals?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> });
    }
    setMessage('Referral reward settled.');
  }

  async function copyLink() {
    await navigator.clipboard.writeText('https://inotech.ai/refer?code=INO-REF-2034');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-5">
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading referrals snapshot...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Refer &amp; Earn</h1>
            <p className="mt-2 text-sm text-slate-500">Track referral campaigns, conversion funnel, and reward payouts.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCampaignModal(true)}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)]"
          >
            <Plus size={15} /> New Campaign
          </button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Total Invites</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{totalInvites}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Joined</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{joined}</p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Rewarded</p>
          <p className="mt-2 text-5xl leading-none font-black text-emerald-700">{rewarded}</p>
        </article>
        <article className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700">Payout</p>
          <p className="mt-2 text-5xl leading-none font-black text-violet-700">{money(totalRewardPayout)}</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.45fr_1.05fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Referral Ledger</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                <Search size={15} className="text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search referrer..."
                  className="w-[170px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | ReferralStatus)}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>Pending</option>
                <option>Joined</option>
                <option>Rewarded</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f8fafe]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-3">Referrer</th>
                  <th className="px-4 py-3">Referral</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Purchase</th>
                  <th className="px-4 py-3">Reward</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredReferrals.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-slate-800">{entry.referrer}</p>
                      <p className="text-xs text-slate-500">{entry.date}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{entry.referralName}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{entry.source}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(entry.purchaseValue)}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(entry.reward)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(entry.status)}`}>{entry.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void markRewarded(entry.id)}
                        disabled={saving}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
                      >
                        Mark Rewarded
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredReferrals.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={7} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                      No referrals found for selected filter.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Referral Link</h3>
            <p className="mt-2 text-sm text-slate-500">Share this link with customers.</p>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
              inotech.ai/refer?code=INO-REF-2034
            </div>
            <button
              type="button"
              onClick={copyLink}
              className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <Copy size={14} /> {copied ? 'Copied' : 'Copy Link'}
            </button>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Campaigns</h3>
            <div className="mt-3 space-y-2.5">
              {campaigns.map((campaign) => (
                <div key={campaign.id} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{campaign.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {campaign.channel} • {campaign.rewardType}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#2f45ff]">
                        Sent {campaign.sent.toLocaleString()} • Converted {campaign.conversions}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleCampaign(campaign.id)}
                      disabled={saving}
                      className={`h-7 w-12 rounded-full border p-1 transition ${
                        campaign.active ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'
                      }`}
                    >
                      <span className={`block h-5 w-5 rounded-full bg-white transition ${campaign.active ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>
                </div>
              ))}
              {campaigns.length === 0 ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-500">No referral campaigns found.</div> : null}
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Performance Snapshot</h3>
            <div className="mt-3 space-y-2">
              <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700">
                <Users size={14} /> Conversion: {conversion}%
              </p>
              <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700">
                <Gift size={14} /> Avg reward: {money(totalRewardPayout / Math.max(1, rewarded))}
              </p>
              <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700">
                <Megaphone size={14} /> Active campaigns: {campaigns.filter((campaign) => campaign.active).length}
              </p>
            </div>
          </article>
        </aside>
      </section>

      <Modal isOpen={showCampaignModal} onClose={() => setShowCampaignModal(false)} title="Create Referral Campaign" maxWidth="max-w-md">
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Campaign Name</span>
            <input
              value={newCampaign.name}
              onChange={(e) => setNewCampaign((prev) => ({ ...prev, name: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Channel</span>
            <select
              value={newCampaign.channel}
              onChange={(e) => setNewCampaign((prev) => ({ ...prev, channel: e.target.value as Campaign['channel'] }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            >
              <option>WhatsApp</option>
              <option>SMS</option>
              <option>In-App</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Reward Type</span>
            <input
              value={newCampaign.rewardType}
              onChange={(e) => setNewCampaign((prev) => ({ ...prev, rewardType: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={() => void createCampaign()}
          disabled={saving}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2f45ff] text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:opacity-50"
        >
          <Send size={14} /> Launch Campaign
        </button>
      </Modal>
    </div>
  );
}
