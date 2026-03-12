'use client';

import { useEffect, useMemo, useState } from 'react';
import { BadgePercent, Crown, Gift, Plus, Search, Star, Trophy } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { adjustCustomerPoints, getCustomers } from '@/lib/actions/customer';
import { getLoyaltyRules, setLoyaltyRuleStatus } from '@/lib/actions/loyalty';

type Tier = 'Silver' | 'Gold' | 'Platinum';

type Member = {
  id: string;
  name: string;
  phone: string;
  tier: Tier;
  points: number;
  lifetimeSpend: number;
  creditBalance: number;
  visits: number;
};

type Rule = {
  id: string;
  title: string;
  description: string;
  active: boolean;
  value: string;
};

const defaultRules: Rule[] = [
  { id: 'r1', title: 'Base earn rate', description: 'Points earned per purchase amount.', active: true, value: '1 point / ₹100' },
  { id: 'r2', title: 'Birthday bonus', description: 'Special points on birthday month bill.', active: true, value: '+500 points' },
  { id: 'r3', title: 'Referral reward', description: 'Reward for successful referral joins.', active: true, value: '+200 points' },
  { id: 'r4', title: 'Expiry policy', description: 'Auto-expire points after inactivity.', active: false, value: '180 days' },
];

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function tierTone(tier: Tier) {
  if (tier === 'Platinum') return 'bg-violet-100 text-violet-700 border-violet-200';
  if (tier === 'Gold') return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function tierFromPoints(points: number): Tier {
  if (points >= 2000) return 'Platinum';
  if (points >= 800) return 'Gold';
  return 'Silver';
}

export default function LoyaltyPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [rules, setRules] = useState<Rule[]>(defaultRules);
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'All' | Tier>('All');
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [rewardPoints, setRewardPoints] = useState('100');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rulesReady, setRulesReady] = useState(true);
  const [message, setMessage] = useState('');

  async function loadMembers(preferredId?: string) {
    setLoading(true);
    const result = await getCustomers();

    if (result.success && Array.isArray(result.data)) {
      const mapped = (result.data as Array<Record<string, unknown>>).map((row) => {
        const points = Number(row.loyalty_points ?? 0);
        const creditBalance = Number(row.credit_balance ?? 0);
        return {
          id: String(row.id),
          name: String(row.name ?? 'Walk-in Customer'),
          phone: String(row.phone ?? '+91 00000 00000'),
          tier: tierFromPoints(points),
          points,
          lifetimeSpend: points * 100 + creditBalance * 4,
          creditBalance,
          visits: Math.max(1, Math.round(points / 40)),
        } satisfies Member;
      });
      setMembers(mapped);
      const nextSelected = preferredId && mapped.some((entry) => entry.id === preferredId) ? preferredId : mapped[0]?.id ?? '';
      setSelectedMemberId(nextSelected);
    } else if (!result.success) {
      setMessage(result.error ?? 'Failed to load loyalty members.');
    }
    setLoading(false);
  }

  async function loadRules() {
    const result = await getLoyaltyRules();
    if (!result.success || !result.data) {
      setMessage(result.error ?? 'Failed to load loyalty rules.');
      return;
    }

    const payload = result.data as { rules?: Rule[]; backendReady?: boolean };
    setRules((payload.rules ?? defaultRules) as Rule[]);
    setRulesReady(Boolean(payload.backendReady ?? true));
    if (payload.backendReady === false) {
      setMessage('Loyalty rule persistence table missing. Run supabase/tenant-settings.sql for DB rule toggles.');
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      await Promise.all([loadMembers(), loadRules()]);
      if (cancelled) return;
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((member) => {
      const textMatch = q.length === 0 || member.name.toLowerCase().includes(q) || member.phone.includes(q);
      const tierMatch = tierFilter === 'All' || member.tier === tierFilter;
      return textMatch && tierMatch;
    });
  }, [members, query, tierFilter]);

  const totalMembers = members.length;
  const activePoints = members.reduce((sum, member) => sum + member.points, 0);
  const redemptionValue = Math.round(activePoints * 0.7);
  const platinumMembers = members.filter((member) => member.tier === 'Platinum').length;
  const selectedMember = members.find((member) => member.id === selectedMemberId) ?? members[0] ?? null;

  async function toggleRule(ruleId: string) {
    const current = rules.find((rule) => rule.id === ruleId);
    if (!current) return;
    const nextActive = !current.active;

    setRules((prev) => prev.map((rule) => (rule.id === ruleId ? { ...rule, active: nextActive } : rule)));
    const result = await setLoyaltyRuleStatus(ruleId, nextActive);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to update loyalty rule.');
      await loadRules();
      return;
    }
    setMessage('Loyalty rule updated.');
  }

  async function grantRewardPoints() {
    const value = Number(rewardPoints || 0);
    if (value <= 0) return;
    if (!selectedMember?.id) return;

    setSaving(true);
    const result = await adjustCustomerPoints(selectedMember.id, value);
    setSaving(false);

    if (!result.success && result.error) {
      setMessage(result.error);
      return;
    } else {
      setMessage('Reward points added.');
    }

    await loadMembers(selectedMember.id);
    setShowRewardModal(false);
  }

  async function redeemMemberPoints(memberId: string) {
    setSaving(true);
    const result = await adjustCustomerPoints(memberId, -100);
    setSaving(false);

    if (!result.success && result.error) {
      setMessage(result.error);
      return;
    }
    await loadMembers(memberId);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Loyalty Engine</h1>
            <p className="mt-2 text-sm text-slate-500">Tier rules, point balance, reward redemptions, and retention controls.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowRewardModal(true)}
            disabled={saving}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:opacity-50"
          >
            <Plus size={15} /> Reward Points
          </button>
        </div>
      </section>
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading members...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

      <section className="grid gap-4 md:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Members</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{totalMembers}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Active Points</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{activePoints.toLocaleString()}</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Estimated Liability</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{money(redemptionValue)}</p>
        </article>
        <article className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700">Platinum Members</p>
          <p className="mt-2 text-5xl leading-none font-black text-violet-700">{platinumMembers}</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.55fr_0.95fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Loyalty Members</h2>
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
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as 'All' | Tier)}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>Silver</option>
                <option>Gold</option>
                <option>Platinum</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#f8fafe]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">Points</th>
                  <th className="px-4 py-3">Lifetime Spend</th>
                  <th className="px-4 py-3">Visits</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((member) => (
                  <tr
                    key={member.id}
                    className={`border-t border-slate-100 ${member.id === selectedMember?.id ? 'bg-[#f1f4ff]' : ''}`}
                    onClick={() => setSelectedMemberId(member.id)}
                  >
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-slate-800">{member.name}</p>
                      <p className="text-xs text-slate-500">{member.phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${tierTone(member.tier)}`}>{member.tier}</span>
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{member.points.toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(member.lifetimeSpend)}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{member.visits}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void redeemMemberPoints(member.id);
                    }}
                        disabled={saving || !member.id}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
                      >
                        Redeem 100
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredMembers.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={6} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                      No loyalty members found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Tier Snapshot</h3>
            <div className="mt-4 space-y-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700">
                  <Trophy size={14} className="text-slate-500" /> Silver
                </p>
                <p className="mt-1 text-xl font-black text-slate-900">{members.filter((member) => member.tier === 'Silver').length}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="inline-flex items-center gap-1 text-sm font-semibold text-amber-700">
                  <Star size={14} className="text-amber-600" /> Gold
                </p>
                <p className="mt-1 text-xl font-black text-amber-700">{members.filter((member) => member.tier === 'Gold').length}</p>
              </div>
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
                <p className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700">
                  <Crown size={14} className="text-violet-600" /> Platinum
                </p>
                <p className="mt-1 text-xl font-black text-violet-700">{members.filter((member) => member.tier === 'Platinum').length}</p>
              </div>
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Rule Configuration</h3>
            <div className="mt-3 space-y-2.5">
              {rules.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{rule.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{rule.description}</p>
                      <p className="mt-1 text-xs font-semibold text-[#2f45ff]">{rule.value}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleRule(rule.id)}
                      disabled={!rulesReady}
                      className={`h-7 w-12 rounded-full border p-1 transition ${rule.active ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'}`}
                    >
                      <span className={`block h-5 w-5 rounded-full bg-white transition ${rule.active ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Selected Member</h3>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-sm font-semibold text-slate-800">{selectedMember?.name ?? '-'}</p>
              <p className="text-xs text-slate-500">{selectedMember?.phone ?? '-'}</p>
              <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[#2f45ff]">
                <Gift size={14} /> {(selectedMember?.points ?? 0).toLocaleString()} points
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-sm text-slate-600">
                <BadgePercent size={14} /> Credit balance {money(selectedMember?.creditBalance ?? 0)}
              </p>
            </div>
          </article>
        </aside>
      </section>

      <Modal isOpen={showRewardModal} onClose={() => setShowRewardModal(false)} title="Grant Reward Points" maxWidth="max-w-md">
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Customer</span>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            >
              {members.length === 0 ? <option value="">No members</option> : null}
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Points</span>
            <input
              type="number"
              value={rewardPoints}
              onChange={(e) => setRewardPoints(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={grantRewardPoints}
          disabled={saving || !selectedMember}
          className="mt-3 h-11 w-full rounded-xl bg-[#2f45ff] text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Add Points'}
        </button>
      </Modal>
    </div>
  );
}
