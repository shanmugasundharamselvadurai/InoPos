'use client';

import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, CircleCheck, MapPin, Plus, Search, ShieldCheck, Store, Users } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { createBranch, getBranches, updateBranchProfile } from '@/lib/actions/branch';
import { getSubscriptionOverview } from '@/lib/actions/subscription';
import { PLAN_BRANCH_LIMITS, type PlanId } from '@/lib/data/plan-limits';

type BranchStatus = 'Active' | 'Pending Setup' | 'Paused';
type FilingStatus = 'Filed' | 'Due Soon' | 'Overdue';

type Branch = {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  manager: string;
  staffCount: number;
  terminals: number;
  monthlySales: number;
  status: BranchStatus;
  isPrimary: boolean;
  setupProgress: number;
  gstin: string;
  filingStatus: FilingStatus;
};

const EMPTY_BRANCH: Branch = {
  id: '',
  name: 'No Branch',
  code: '-',
  city: '-',
  address: 'Address pending',
  manager: 'Unassigned',
  staffCount: 0,
  terminals: 1,
  monthlySales: 0,
  status: 'Pending Setup',
  isPrimary: false,
  setupProgress: 0,
  gstin: 'GSTIN Pending',
  filingStatus: 'Due Soon',
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function statusTone(status: BranchStatus) {
  if (status === 'Active') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (status === 'Paused') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-amber-100 text-amber-700 border-amber-200';
}

function filingTone(status: FilingStatus) {
  if (status === 'Filed') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (status === 'Due Soon') return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-rose-100 text-rose-700 border-rose-200';
}

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | BranchStatus>('All');
  const [selectedId, setSelectedId] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [newBranch, setNewBranch] = useState({
    name: '',
    code: '',
    city: '',
    address: '',
    manager: '',
    gstin: '',
  });

  const [planId, setPlanId] = useState<PlanId>('growth');
  const branchLimit = PLAN_BRANCH_LIMITS[planId] ?? PLAN_BRANCH_LIMITS.growth;

  async function loadBranches(preferredId?: string) {
    setLoading(true);
    const result = await getBranches();
    if (!result.success || !Array.isArray(result.data)) {
      setMessage(result.error ?? 'Failed to load branches.');
      setLoading(false);
      return;
    }

    const mapped = (result.data as Array<Record<string, unknown>>).map((row, index) => ({
      id: String(row.id ?? `b-${index}`),
      name: String(row.name ?? 'Branch'),
      code: String(row.code ?? `BR-${String(index + 1).padStart(3, '0')}`),
      city: String(row.city ?? 'Unknown'),
      address: String(row.address ?? 'Address pending'),
      manager: String(row.manager ?? 'Unassigned'),
      staffCount: Number(row.staff_count ?? 0),
      terminals: Number(row.terminals ?? 1),
      monthlySales: Number(row.monthly_sales ?? 0),
      status: String(row.status ?? 'Active') === 'Paused' ? 'Paused' : String(row.status ?? 'Active') === 'Pending Setup' ? 'Pending Setup' : 'Active',
      isPrimary: Boolean(row.is_primary ?? false),
      setupProgress: Number(row.setup_progress ?? 100),
      gstin: String(row.gstin ?? 'GSTIN Pending'),
      filingStatus: String(row.filing_status ?? 'Due Soon') === 'Filed' ? 'Filed' : String(row.filing_status ?? 'Due Soon') === 'Overdue' ? 'Overdue' : 'Due Soon',
    })) satisfies Branch[];

    setBranches(mapped);
    if (mapped.length === 0) {
      setSelectedId('');
    } else if (preferredId && mapped.some((branch) => branch.id === preferredId)) {
      setSelectedId(preferredId);
    } else if (!mapped.some((branch) => branch.id === selectedId)) {
      setSelectedId(mapped[0].id);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadBranches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadPlan() {
      const result = await getSubscriptionOverview();
      if (cancelled) return;
      if (result.success && result.data) {
        const plan = String((result.data as { plan?: string } | undefined)?.plan ?? 'growth').toLowerCase();
        const normalized: PlanId = plan === 'starter' || plan === 'growth' || plan === 'pro' || plan === 'enterprise' ? (plan as PlanId) : 'growth';
        setPlanId(normalized);
      }
    }

    void loadPlan();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredBranches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return branches.filter((branch) => {
      const textMatch = q.length === 0 || branch.name.toLowerCase().includes(q) || branch.code.toLowerCase().includes(q) || branch.city.toLowerCase().includes(q);
      const statusMatch = statusFilter === 'All' || branch.status === statusFilter;
      return textMatch && statusMatch;
    });
  }, [branches, query, statusFilter]);

  const selectedBranch = useMemo(() => branches.find((branch) => branch.id === selectedId) ?? branches[0] ?? EMPTY_BRANCH, [branches, selectedId]);
  const activeCount = useMemo(() => branches.filter((branch) => branch.status === 'Active').length, [branches]);
  const pendingCount = useMemo(() => branches.filter((branch) => branch.status === 'Pending Setup').length, [branches]);
  const monthlySales = useMemo(() => branches.reduce((sum, branch) => sum + branch.monthlySales, 0), [branches]);
  const limitUsage = (branches.length / branchLimit) * 100;

  async function addBranch() {
    if (!newBranch.name.trim() || !newBranch.code.trim() || !newBranch.city.trim()) return;
    if (branches.length >= branchLimit) return;

    setSaving(true);
    const createResult = await createBranch({
      name: newBranch.name.trim(),
      address: `${newBranch.address.trim() || 'Address pending'}${newBranch.city ? `, ${newBranch.city.trim()}` : ''}`,
      code: newBranch.code.trim().toUpperCase(),
      city: newBranch.city.trim(),
      manager: newBranch.manager.trim(),
      gstin: newBranch.gstin.trim(),
    });
    setSaving(false);

    if (!createResult.success) {
      setMessage(createResult.error ?? 'Failed to create branch.');
      setTimeout(() => setMessage(''), 2000);
      return;
    }

    const createdId = (createResult.data as { id?: string } | undefined)?.id ?? `b-${Date.now()}`;
    await loadBranches(createdId);
    setShowAddModal(false);
    setNewBranch({ name: '', code: '', city: '', address: '', manager: '', gstin: '' });
    setMessage('Branch created successfully.');
    setTimeout(() => setMessage(''), 1600);
  }

  async function setPrimaryBranch(branchId: string) {
    if (!branchId) return;
    setSaving(true);
    const result = await updateBranchProfile(branchId, { is_primary: true, status: 'Active' });
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to set primary branch.');
      return;
    }
    await loadBranches(branchId);
  }

  async function togglePause(branchId: string) {
    if (!branchId) return;
    const branch = branches.find((item) => item.id === branchId);
    if (!branch) return;
    const nextStatus: BranchStatus = branch.status === 'Paused' ? (branch.setupProgress === 100 ? 'Active' : 'Pending Setup') : 'Paused';

    setSaving(true);
    const result = await updateBranchProfile(branchId, { status: nextStatus });
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to update branch status.');
      return;
    }
    await loadBranches(branchId);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Branch Management</h1>
            <p className="mt-2 text-sm text-slate-500">Manage branch setup, compliance, and operational status across all locations.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            disabled={saving || branches.length >= branchLimit}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={15} /> Add Branch
          </button>
        </div>
      </section>
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600">Loading branches...</div>
      ) : null}
      {message ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{message}</div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Total Branches</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{branches.length}</p>
          <p className="mt-2 text-xs font-medium text-slate-500">
            Plan limit {branches.length}/{branchLimit}
          </p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Active Branches</p>
          <p className="mt-2 text-5xl leading-none font-black text-emerald-700">{activeCount}</p>
          <p className="mt-2 text-xs font-medium text-emerald-700">Live POS operations</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Pending Setup</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{pendingCount}</p>
          <p className="mt-2 text-xs font-medium text-amber-700">Needs onboarding completion</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Monthly Sales</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{money(monthlySales)}</p>
          <p className="mt-2 text-xs font-medium text-blue-700">Combined branch revenue</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_0.9fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Branches</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                <Search size={15} className="text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search branch..."
                  className="w-[180px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | BranchStatus)}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>Active</option>
                <option>Pending Setup</option>
                <option>Paused</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 p-4 md:grid-cols-2">
            {filteredBranches.map((branch) => (
              <button
                key={branch.id}
                type="button"
                onClick={() => setSelectedId(branch.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  branch.id === selectedBranch.id ? 'border-[#2f45ff] bg-[#f1f4ff]' : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold tracking-tight text-slate-900">{branch.name}</p>
                    <p className="mt-0.5 text-xs font-semibold text-slate-500">{branch.code}</p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(branch.status)}`}>{branch.status}</span>
                </div>

                <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                  <MapPin size={13} />
                  {branch.city}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-slate-50 p-2">
                    <p className="text-[11px] text-slate-500">Staff</p>
                    <p className="text-sm font-semibold text-slate-800">{branch.staffCount}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2">
                    <p className="text-[11px] text-slate-500">POS</p>
                    <p className="text-sm font-semibold text-slate-800">{branch.terminals}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2">
                    <p className="text-[11px] text-slate-500">Setup</p>
                    <p className="text-sm font-semibold text-slate-800">{branch.setupProgress}%</p>
                  </div>
                </div>

                <div className="mt-3 h-1.5 rounded-full bg-slate-100">
                  <div className="h-1.5 rounded-full bg-[#2f45ff]" style={{ width: `${branch.setupProgress}%` }} />
                </div>
              </button>
            ))}
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xl leading-none font-black tracking-tight text-slate-900">{selectedBranch.name}</p>
                <p className="mt-1 text-xs font-semibold text-slate-500">{selectedBranch.code}</p>
              </div>
              {selectedBranch.isPrimary ? (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Primary</span>
              ) : null}
            </div>

            <div className="mt-4 space-y-2">
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <MapPin size={14} className="text-slate-400" />
                {selectedBranch.address}
              </p>
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Users size={14} className="text-slate-400" />
                Manager: {selectedBranch.manager}
              </p>
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Store size={14} className="text-slate-400" />
                Revenue: {money(selectedBranch.monthlySales)}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPrimaryBranch(selectedBranch.id)}
                disabled={saving || !selectedBranch.id || selectedBranch.isPrimary}
                className="h-10 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:opacity-45"
              >
                Set as Primary
              </button>
              <button
                type="button"
                onClick={() => togglePause(selectedBranch.id)}
                disabled={saving || !selectedBranch.id}
                className="h-10 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                {selectedBranch.status === 'Paused' ? 'Resume Branch' : 'Pause Branch'}
              </button>
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-lg font-black tracking-tight text-slate-900">Compliance</h3>
            <div className="mt-3 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">GSTIN</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">{selectedBranch.gstin}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Filing Status</p>
                <span className={`mt-1 inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${filingTone(selectedBranch.filingStatus)}`}>
                  {selectedBranch.filingStatus}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Security Checks</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
                  <ShieldCheck size={14} /> RLS + Session Guard Active
                </p>
              </div>
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-lg font-black tracking-tight text-slate-900">Plan Usage</h3>
            <div className="mt-3 h-2 rounded-full bg-slate-100">
              <div className="h-2 rounded-full bg-[#2f45ff]" style={{ width: `${limitUsage}%` }} />
            </div>
            <p className="mt-2 text-xs font-medium text-slate-500">
              {branches.length} of {branchLimit} branches used
            </p>
            {branches.length >= branchLimit ? (
              <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                <CircleAlert size={13} /> Upgrade plan to add more branches
              </p>
            ) : (
              <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <CircleCheck size={13} /> Capacity available for new branches
              </p>
            )}
          </article>
        </aside>
      </section>

      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add Branch" maxWidth="max-w-lg">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Branch Name</span>
            <input
              value={newBranch.name}
              onChange={(e) => setNewBranch((prev) => ({ ...prev, name: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Branch Code</span>
            <input
              value={newBranch.code}
              onChange={(e) => setNewBranch((prev) => ({ ...prev, code: e.target.value }))}
              placeholder="BR-005"
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">City</span>
            <input
              value={newBranch.city}
              onChange={(e) => setNewBranch((prev) => ({ ...prev, city: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Address</span>
            <input
              value={newBranch.address}
              onChange={(e) => setNewBranch((prev) => ({ ...prev, address: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Manager</span>
            <input
              value={newBranch.manager}
              onChange={(e) => setNewBranch((prev) => ({ ...prev, manager: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">GSTIN</span>
            <input
              value={newBranch.gstin}
              onChange={(e) => setNewBranch((prev) => ({ ...prev, gstin: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={addBranch}
          disabled={saving || branches.length >= branchLimit}
          className="mt-3 h-11 w-full rounded-xl bg-[#2f45ff] text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Create Branch'}
        </button>
      </Modal>
    </div>
  );
}
