'use client';

import { useMemo, useState } from 'react';
import { Check, CircleHelp, MapPin, ReceiptText, Store, UserPlus, Warehouse } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createBranch, updateBranchProfile } from '@/lib/actions/branch';
import { createStaffProfile } from '@/lib/actions/staff';

type StepKey = 'branch' | 'staff' | 'inventory' | 'tax';

type Step = {
  key: StepKey;
  label: string;
  helper: string;
};

const steps: Step[] = [
  { key: 'branch', label: 'Branch Details', helper: 'Location and tax info' },
  { key: 'staff', label: 'Staff Assignment', helper: 'Managers and associates' },
  { key: 'inventory', label: 'Inventory Sync', helper: 'Stock initialization' },
  { key: 'tax', label: 'Tax & Billing', helper: 'Regional configurations' },
];

export default function BranchSetupPage() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const [branchId, setBranchId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    branchName: '',
    branchCode: 'BR-001',
    address: '',
    city: '',
    zip: '',
    gstin: '',
    currency: 'INR - Indian Rupee',
    managerName: 'Sarah Jenkins',
    managerEmail: 'sarah@retailops.in',
    managerRole: 'Branch Manager',
    cashierCount: '4',
    openingStockMode: 'Upload CSV',
    defaultReorderDays: '7',
    autoPurchaseSuggestions: true,
    invoicePrefix: 'INO-MAIN',
    taxMode: 'GST',
    cgst: '9',
    sgst: '9',
    receiptPrefix: 'INO',
    mapPinningEnabled: true,
  });

  const step = steps[activeIndex];

  async function ensureBranch(): Promise<string | null> {
    if (branchId) return branchId;

    const result = await createBranch({
      name: form.branchName.trim(),
      address: `${form.address}${form.city ? `, ${form.city}` : ''}${form.zip ? ` - ${form.zip}` : ''}`,
      code: form.branchCode.trim() || undefined,
      city: form.city.trim() || undefined,
      manager: form.managerName.trim() || undefined,
      gstin: form.gstin.trim() || undefined,
    });

    if (!result.success) {
      setError(result.error ?? 'Failed to create branch.');
      return null;
    }

    const createdId = String((result.data as { id?: string } | undefined)?.id ?? '');
    if (!createdId) {
      setError('Branch created but id was not returned.');
      return null;
    }

    setBranchId(createdId);
    return createdId;
  }

  const canNext = useMemo(() => {
    if (!step) return false;
    if (step.key === 'branch') return form.branchName.trim().length > 0 && form.address.trim().length > 0;
    if (step.key === 'staff') return form.managerName.trim().length > 0 && form.managerEmail.trim().length > 0;
    if (step.key === 'inventory') return Number(form.defaultReorderDays) > 0;
    if (step.key === 'tax') return form.taxMode.length > 0 && form.invoicePrefix.trim().length > 0;
    return true;
  }, [form, step]);

  const headerIcon =
    step.key === 'staff' ? <UserPlus size={20} /> : step.key === 'inventory' ? <Warehouse size={20} /> : step.key === 'tax' ? <ReceiptText size={20} /> : <Store size={20} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
      <aside className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">Branch Setup</h1>
          <p className="mt-2 text-sm text-slate-500">Complete these steps to activate your new retail location.</p>
        </div>

        <ol className="space-y-5">
          {steps.map((s, index) => {
            const isActive = index === activeIndex;
            const isDone = index < activeIndex;

            return (
              <li key={s.key} className="relative pl-14">
                {index !== steps.length - 1 ? <span className="absolute left-[18px] top-9 h-[56px] w-px bg-slate-200" /> : null}
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  className={`absolute left-0 top-0.5 flex h-9 w-9 items-center justify-center rounded-full border text-sm font-black transition ${
                    isDone
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : isActive
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-300 bg-white text-slate-500 hover:border-blue-300 hover:text-blue-700'
                  }`}
                  aria-label={s.label}
                >
                  {isDone ? <Check size={16} /> : index + 1}
                </button>
                <div className="min-w-0">
                  <p className={`text-xl font-bold tracking-tight ${isActive ? 'text-blue-700' : 'text-slate-700'}`}>{s.label}</p>
                  <p className="text-sm text-slate-500">{s.helper}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="rounded-3xl border border-indigo-100 bg-indigo-50/60 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-600 text-white">
              <CircleHelp size={18} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Pro Tip</p>
              <p className="mt-1 text-xs text-slate-600">You can always edit these details later in branch settings.</p>
            </div>
          </div>
        </div>
      </aside>

      <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-4xl font-black tracking-tight text-slate-900">{step.label}</h2>
            <p className="mt-2 text-sm text-slate-500">Please provide the basic information about your new retail location.</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
            {headerIcon}
          </div>
        </div>

        {step.key === 'branch' ? (
          <div className="mt-8 space-y-7">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Branch Name *</label>
                <input
                  value={form.branchName}
                  onChange={(e) => setForm((prev) => ({ ...prev, branchName: e.target.value }))}
                  placeholder="e.g. Downtown Plaza Store"
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Branch Code</label>
                <input
                  value={form.branchCode}
                  onChange={(e) => setForm((prev) => ({ ...prev, branchCode: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Location & Contact</p>
              <div className="mt-4">
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Address *</label>
                <textarea
                  value={form.address}
                  onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  placeholder="Street address, P.O. box, company name, c/o"
                  className="mt-2 min-h-[96px] w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">City</label>
                  <input
                    value={form.city}
                    onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                    className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Zip / Postal Code</label>
                  <input
                    value={form.zip}
                    onChange={(e) => setForm((prev) => ({ ...prev, zip: e.target.value }))}
                    className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                  />
                </div>
              </div>

              <div className="mt-6">
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Map Location</label>
                <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-emerald-50">
                  <div className="flex h-[160px] items-center justify-center bg-[linear-gradient(90deg,rgba(16,185,129,0.15)_1px,transparent_1px),linear-gradient(rgba(16,185,129,0.15)_1px,transparent_1px)] bg-[size:24px_24px]">
                    <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm">
                      <MapPin size={14} className="text-blue-700" /> Pin location on map
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-6">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Legal Information</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">GSTIN / Tax ID</label>
                    <input
                      value={form.gstin}
                      onChange={(e) => setForm((prev) => ({ ...prev, gstin: e.target.value }))}
                      placeholder="22AAAAA0000A1Z5"
                      className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Primary Currency</label>
                    <select
                      value={form.currency}
                      onChange={(e) => setForm((prev) => ({ ...prev, currency: e.target.value }))}
                      className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                    >
                      <option>INR - Indian Rupee</option>
                      <option>USD - United States Dollar</option>
                      <option>EUR - Euro</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {step.key === 'staff' ? (
          <div className="mt-8 space-y-7">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Manager Name *</label>
                <input
                  value={form.managerName}
                  onChange={(e) => setForm((prev) => ({ ...prev, managerName: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Manager Email *</label>
                <input
                  value={form.managerEmail}
                  onChange={(e) => setForm((prev) => ({ ...prev, managerEmail: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Default Role</label>
                <select
                  value={form.managerRole}
                  onChange={(e) => setForm((prev) => ({ ...prev, managerRole: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                >
                  <option>Branch Manager</option>
                  <option>Senior Cashier</option>
                  <option>Supervisor</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Initial Cashier Seats</label>
                <input
                  value={form.cashierCount}
                  onChange={(e) => setForm((prev) => ({ ...prev, cashierCount: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-900">Role presets to be assigned</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <span className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">1 Manager</span>
                <span className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">2 Cashiers</span>
                <span className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">1 Inventory Staff</span>
              </div>
            </div>
          </div>
        ) : null}

        {step.key === 'inventory' ? (
          <div className="mt-8 space-y-7">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Opening Stock Mode</label>
                <select
                  value={form.openingStockMode}
                  onChange={(e) => setForm((prev) => ({ ...prev, openingStockMode: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                >
                  <option>Upload CSV</option>
                  <option>Copy from Main Branch</option>
                  <option>Start Empty</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Default Reorder Days</label>
                <input
                  value={form.defaultReorderDays}
                  onChange={(e) => setForm((prev) => ({ ...prev, defaultReorderDays: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Enable Auto Purchase Suggestions</p>
                  <p className="text-xs text-slate-600">Generate draft purchase entries for low-stock SKUs.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, autoPurchaseSuggestions: !prev.autoPurchaseSuggestions }))}
                  className={`h-8 w-14 rounded-full border p-1 transition ${form.autoPurchaseSuggestions ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-slate-200'}`}
                >
                  <span className={`block h-6 w-6 rounded-full bg-white transition ${form.autoPurchaseSuggestions ? 'translate-x-6' : 'translate-x-0'}`} />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Inventory bootstrap checklist</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li>• Import product catalog and baseline stock</li>
                <li>• Validate branch transfer rules</li>
                <li>• Enable damage/wastage reasons</li>
              </ul>
            </div>
          </div>
        ) : null}

        {step.key === 'tax' ? (
          <div className="mt-8 space-y-7">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Tax Mode</label>
                <select
                  value={form.taxMode}
                  onChange={(e) => setForm((prev) => ({ ...prev, taxMode: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                >
                  <option>GST</option>
                  <option>VAT</option>
                  <option>No Tax</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Invoice Prefix</label>
                <input
                  value={form.invoicePrefix}
                  onChange={(e) => setForm((prev) => ({ ...prev, invoicePrefix: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">CGST (%)</label>
                <input
                  value={form.cgst}
                  onChange={(e) => setForm((prev) => ({ ...prev, cgst: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">SGST (%)</label>
                <input
                  value={form.sgst}
                  onChange={(e) => setForm((prev) => ({ ...prev, sgst: e.target.value }))}
                  className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Receipt Prefix</label>
              <input
                value={form.receiptPrefix}
                onChange={(e) => setForm((prev) => ({ ...prev, receiptPrefix: e.target.value }))}
                className="mt-2 h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-400"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <p className="text-sm font-semibold text-slate-900">Compliance preview</p>
              <p className="mt-1 text-sm text-slate-600">GSTR-1 summary and monthly GST reports will use this branch configuration.</p>
            </div>
          </div>
        ) : null}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-6">
          <button
            type="button"
            onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
            disabled={activeIndex === 0}
            className="h-12 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-40"
          >
            Back
          </button>

          <button
            type="button"
            onClick={async () => {
              setError('');
              setSaving(true);

              // Persist branch as early as possible so later steps can attach staff + settings.
              let ensuredBranchId: string | null = branchId || null;
              const shouldEnsureBranch = step.key === 'branch' || activeIndex === steps.length - 1;
              if (!ensuredBranchId && shouldEnsureBranch) {
                ensuredBranchId = await ensureBranch();
              }

              if (!ensuredBranchId && shouldEnsureBranch) {
                setSaving(false);
                return;
              }

              if (ensuredBranchId) {
                // Update progress & manager details step-by-step.
                const progress =
                  step.key === 'branch' ? 25 : step.key === 'staff' ? 50 : step.key === 'inventory' ? 75 : 100;
                const nextStatus = activeIndex === steps.length - 1 ? 'Active' : 'Pending Setup';

                const profileResult = await updateBranchProfile(ensuredBranchId, {
                  name: form.branchName.trim(),
                  address: `${form.address}${form.city ? `, ${form.city}` : ''}${form.zip ? ` - ${form.zip}` : ''}`,
                  code: form.branchCode.trim() || `BR-${Date.now().toString().slice(-3)}`,
                  city: form.city.trim() || 'Unknown',
                  manager: form.managerName.trim() || 'Unassigned',
                  gstin: form.gstin.trim(),
                  status: nextStatus,
                  setup_progress: progress,
                  filing_status: 'Due Soon',
                  terminals: Math.max(1, Number.parseInt(form.cashierCount, 10) || 1),
                  metadata: {
                    zip: form.zip.trim(),
                    currency: form.currency,
                    managerEmail: form.managerEmail.trim(),
                    managerRole: form.managerRole,
                    cashierCount: Number.parseInt(form.cashierCount, 10) || 0,
                    openingStockMode: form.openingStockMode,
                    defaultReorderDays: Number.parseInt(form.defaultReorderDays, 10) || 0,
                    autoPurchaseSuggestions: form.autoPurchaseSuggestions,
                    taxMode: form.taxMode,
                    cgst: Number.parseFloat(form.cgst) || 0,
                    sgst: Number.parseFloat(form.sgst) || 0,
                    invoicePrefix: form.invoicePrefix,
                    receiptPrefix: form.receiptPrefix,
                    mapPinningEnabled: form.mapPinningEnabled,
                  },
                });

                if (!profileResult.success) {
                  setSaving(false);
                  setError(profileResult.error ?? 'Branch created, but profile update failed. Open Branches page and update once.');
                  return;
                }

                if (step.key === 'staff') {
                  const inviteResult = await createStaffProfile({
                    name: form.managerName.trim(),
                    email: form.managerEmail.trim(),
                    phone: '',
                    role: 'Manager',
                    branch: form.branchName.trim(),
                  });

                  // Idempotent: if invite already exists, we continue setup.
                  if (!inviteResult.success && inviteResult.error && !inviteResult.error.toLowerCase().includes('already exists')) {
                    setSaving(false);
                    setError(inviteResult.error);
                    return;
                  }
                }
              }

              setSaving(false);

              if (activeIndex === steps.length - 1) {
                router.push('/dashboard');
                return;
              }

              setActiveIndex((prev) => Math.min(steps.length - 1, prev + 1));
            }}
            disabled={!canNext || saving}
            className="h-12 rounded-2xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-40"
          >
            {activeIndex === steps.length - 1 ? (saving ? 'Saving...' : 'Finish Setup') : 'Continue'}
          </button>
        </div>
        {error ? <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p> : null}
      </section>
    </div>
  );
}
