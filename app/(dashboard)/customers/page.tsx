 'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, Filter, MapPin, Plus, Search } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { addCustomer as addCustomerAction, adjustCustomerPoints, getCustomerWorkspace, settleCustomerCredit, updateCustomer } from '@/lib/actions/customer';
import { getAdminPreferenceSettings } from '@/lib/actions/admin';

type CustomerTier = 'GOLD' | 'SILVER' | 'PLATINUM';

type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  tier: CustomerTier;
  balance: number;
  points: number;
};

type PurchaseRecord = {
  id: string;
  customerId: string;
  date: string;
  items: string;
  amount: number;
  status: 'Paid' | 'Credit';
};

type LoyaltyEvent = {
  id: string;
  customerId: string;
  label: string;
  date: string;
  points: number;
};

type LedgerEntry = {
  id: string;
  customerId: string;
  type: 'DEBIT' | 'CREDIT';
  amount: number;
  ref: string;
  date: string;
};

const EMPTY_CUSTOMER: Customer = {
  id: '',
  name: 'No Customers',
  phone: '-',
  email: '-',
  city: 'Chennai',
  tier: 'SILVER',
  balance: 0,
  points: 0,
};

function money(value: number) {
  return `₹${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function tierFromPoints(points: number): CustomerTier {
  if (points >= 2000) return 'PLATINUM';
  if (points >= 800) return 'GOLD';
  return 'SILVER';
}

function pointsFromTier(tier: CustomerTier): number {
  if (tier === 'PLATINUM') return 2000;
  if (tier === 'GOLD') return 800;
  return 0;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [loyaltyEvents, setLoyaltyEvents] = useState<LoyaltyEvent[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState('');

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMode, setSettleMode] = useState<'Cash' | 'UPI' | 'Card'>('Cash');

  const [newCustomer, setNewCustomer] = useState({
    name: '',
    phone: '',
    email: '',
    city: '',
    tier: 'SILVER' as CustomerTier,
  });

  const [editCustomer, setEditCustomer] = useState({
    name: '',
    phone: '',
    email: '',
    city: '',
  });

  const [creditLimit, setCreditLimit] = useState(50000);

  async function loadWorkspace(targetCustomerId?: string) {
    setLoadingCustomers(true);
    const result = await getCustomerWorkspace(targetCustomerId ?? null);

    if (!result.success || !result.data) {
      setBanner(result.error ?? 'Failed to load customers from server.');
      setLoadingCustomers(false);
      return;
    }
    setBanner('');

    const payload = result.data as {
      customers?: Array<Record<string, unknown>>;
      selectedCustomerId?: string | null;
      purchases?: Array<Record<string, unknown>>;
      loyaltyEvents?: Array<Record<string, unknown>>;
      ledgerEntries?: Array<Record<string, unknown>>;
    };

    const mappedCustomers = (payload.customers ?? []).map((row, index) => {
      const points = Number(row.loyalty_points ?? 0);
      const outstanding = Number(row.credit_balance ?? 0);
      const id = String(row.id ?? `cust-${index + 1}`);
      return {
        id,
        name: String(row.name ?? 'Walk-in Customer'),
        phone: String(row.phone ?? '+91 00000 00000'),
        email: String(row.email ?? `${id.slice(0, 8)}@customer.inotech`),
        city: String(row.city ?? 'Chennai'),
        tier: tierFromPoints(points),
        balance: -outstanding,
        points,
      } satisfies Customer;
    });

    setCustomers(mappedCustomers);
    setPurchases(
      ((payload.purchases ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
        id: String(row.id ?? `#INV-${index + 1}`),
        customerId: String(row.customerId ?? payload.selectedCustomerId ?? targetCustomerId ?? ''),
        date: String(row.date ?? new Date().toLocaleDateString()),
        items: String(row.items ?? 'POS purchase'),
        amount: Number(row.amount ?? 0),
        status: String(row.status ?? 'Paid') === 'Credit' ? 'Credit' : 'Paid',
      }))
    );
    setLoyaltyEvents(
      ((payload.loyaltyEvents ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
        id: String(row.id ?? `l-${index + 1}`),
        customerId: String(row.customerId ?? payload.selectedCustomerId ?? targetCustomerId ?? ''),
        label: String(row.label ?? 'Loyalty update'),
        date: String(row.date ?? new Date().toLocaleDateString()),
        points: Number(row.points ?? 0),
      }))
    );
    setLedgerEntries(
      ((payload.ledgerEntries ?? []) as Array<Record<string, unknown>>).map((row, index) => ({
        id: String(row.id ?? `g-${index + 1}`),
        customerId: String(row.customerId ?? payload.selectedCustomerId ?? targetCustomerId ?? ''),
        type: String(row.type ?? 'CREDIT') === 'DEBIT' ? 'DEBIT' : 'CREDIT',
        amount: Number(row.amount ?? 0),
        ref: String(row.ref ?? ''),
        date: String(row.date ?? new Date().toLocaleDateString()),
      }))
    );

    const nextSelected = String(payload.selectedCustomerId ?? '');
    if (nextSelected && nextSelected !== selectedId) {
      setSelectedId(nextSelected);
    } else if (!nextSelected && mappedCustomers.length > 0 && !selectedId) {
      setSelectedId(mappedCustomers[0].id);
    }

    setLoadingCustomers(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      await loadWorkspace(selectedId || undefined);
      if (cancelled) return;
    }

    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    let cancelled = false;

    async function loadCreditLimit() {
      const result = await getAdminPreferenceSettings();
      if (!result.success || !result.data || cancelled) return;

      const prefs = result.data as Record<string, unknown>;
      const branchPatch = prefs.branchSettings as Record<string, unknown> | undefined;
      const rawLimit = branchPatch?.creditLimit;
      const numeric = Number(rawLimit ?? 0);
      if (Number.isFinite(numeric) && numeric > 0) {
        setCreditLimit(numeric);
      }
    }

    void loadCreditLimit();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!banner) return;
    const timeout = setTimeout(() => setBanner(''), 4500);
    return () => clearTimeout(timeout);
  }, [banner]);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter(
      (customer) => q.length === 0 || customer.name.toLowerCase().includes(q) || customer.phone.includes(q.replace(/\s/g, ''))
    );
  }, [customers, query]);

  const selectedCustomer = useMemo(() => customers.find((customer) => customer.id === selectedId) ?? customers[0] ?? EMPTY_CUSTOMER, [customers, selectedId]);
  const selectedPurchases = useMemo(() => purchases.filter((entry) => entry.customerId === selectedCustomer.id), [purchases, selectedCustomer.id]);
  const selectedLoyalty = useMemo(() => loyaltyEvents.filter((entry) => entry.customerId === selectedCustomer.id), [loyaltyEvents, selectedCustomer.id]);
  const selectedLedger = useMemo(() => ledgerEntries.filter((entry) => entry.customerId === selectedCustomer.id), [ledgerEntries, selectedCustomer.id]);

  const usedCredit = useMemo(() => Math.max(0, Math.abs(Math.min(0, selectedCustomer.balance))), [selectedCustomer.balance]);
  const outstandingAmount = useMemo(() => Math.max(0, Math.abs(Math.min(0, selectedCustomer.balance))), [selectedCustomer.balance]);
  const availableCredit = Math.max(0, creditLimit - usedCredit);
  const usedCreditPct = Math.max(0, Math.min(100, (usedCredit / creditLimit) * 100));
  const nextBillingCycle = useMemo(() => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return next.toLocaleDateString('en-IN', { month: 'short', day: '2-digit' });
  }, []);

  function openSettleModal() {
    if (!selectedCustomer.id || outstandingAmount <= 0) return;
    setSettleAmount(outstandingAmount.toFixed(2));
    setSettleMode('Cash');
    setShowSettleModal(true);
  }

  async function addCustomer() {
    if (!newCustomer.name.trim() || !newCustomer.phone.trim()) return;

    setSaving(true);
    const createResult = await addCustomerAction({
      name: newCustomer.name.trim(),
      phone: newCustomer.phone.trim(),
      email: newCustomer.email.trim() || undefined,
      city: newCustomer.city.trim() || undefined,
      loyalty_points: pointsFromTier(newCustomer.tier),
    });
    setSaving(false);

    if (createResult.success && createResult.data) {
      setBanner('Customer created successfully.');
      const id = String((createResult.data as Record<string, unknown>).id ?? '');
      await loadWorkspace(id || undefined);
    } else {
      if (createResult.error) setBanner(createResult.error);
    }

    setShowAddModal(false);
    setNewCustomer({ name: '', phone: '', email: '', city: '', tier: 'SILVER' });
  }

  async function redeemPoints() {
    if (!selectedCustomer.id) return;

    setSaving(true);
    const result = await adjustCustomerPoints(selectedCustomer.id, -100);
    setSaving(false);

    if (!result.success && result.error) {
      setBanner(result.error);
      return;
    }

    await loadWorkspace(selectedCustomer.id);
  }

  async function settleOutstanding() {
    if (!selectedCustomer.id) return;

    const amount = Number(settleAmount || 0);
    if (Number.isNaN(amount) || amount <= 0) {
      setBanner('Enter a valid settlement amount.');
      return;
    }
    if (amount > outstandingAmount) {
      setBanner('Over-settlement blocked: amount exceeds outstanding credit.');
      return;
    }

    setSaving(true);
    const result = await settleCustomerCredit(selectedCustomer.id, amount, settleMode);
    setSaving(false);

    if (!result.success && result.error?.toLowerCase().includes('over-settlement')) {
      setBanner(result.error);
      return;
    }

    if (!result.success && result.error) {
      setBanner(result.error);
      return;
    }

    await loadWorkspace(selectedCustomer.id);
    setBanner('Outstanding settled successfully.');
    setShowSettleModal(false);
  }

  function openEditCustomer() {
    if (!selectedCustomer.id) return;
    setEditCustomer({
      name: selectedCustomer.name,
      phone: selectedCustomer.phone,
      email: selectedCustomer.email === '-' ? '' : selectedCustomer.email,
      city: selectedCustomer.city,
    });
    setShowEditModal(true);
  }

  async function saveCustomerProfile() {
    if (!selectedCustomer.id) return;
    if (!editCustomer.name.trim() || !editCustomer.phone.trim()) {
      setBanner('Name and phone are required.');
      return;
    }

    setSaving(true);
    const result = await updateCustomer(selectedCustomer.id, {
      name: editCustomer.name.trim(),
      phone: editCustomer.phone.trim(),
      email: editCustomer.email.trim(),
      city: editCustomer.city.trim(),
    });
    setSaving(false);

    if (!result.success) {
      setBanner(result.error ?? 'Failed to update customer profile.');
      return;
    }

    await loadWorkspace(selectedCustomer.id);
    setBanner('Customer profile updated.');
    setShowEditModal(false);
  }

  return (
    <main className="min-h-screen bg-[#f2f4f8]">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex h-[74px] items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#edf1ff] text-[#324bff]">🧾</div>
            <p className="text-3xl font-black tracking-tight text-slate-800">RetailCRM</p>
            <span className="text-sm font-semibold text-slate-400">v2.4</span>
          </div>

          <nav className="hidden items-center gap-8 text-sm font-semibold md:flex">
            <button type="button" className="text-slate-500">
              Dashboard
            </button>
            <button type="button" className="text-[#324bff]">
              Customers
            </button>
            <button type="button" className="text-slate-500">
              Inventory
            </button>
            <button type="button" className="text-slate-500">
              Reports
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <button type="button" className="relative h-10 w-10 rounded-xl border border-slate-200 bg-white text-slate-500">
              <Bell size={16} className="mx-auto" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
            </button>
            <span className="h-9 w-9 rounded-full bg-[linear-gradient(145deg,#ffd6a8,#ffaf74)]" />
          </div>
        </div>
      </header>

      {loadingCustomers ? (
        <div className="mx-4 mt-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading customers...</div>
      ) : null}
      {banner ? <div className="mx-4 mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{banner}</div> : null}

      <section className="grid min-h-[calc(100vh-74px)] grid-cols-[290px_1fr]">
        <aside className="border-r border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
            <Search size={16} className="text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or phone..."
              className="h-11 w-full bg-transparent text-sm font-medium text-slate-700 outline-none placeholder:text-slate-400"
            />
          </div>

          <div className="mt-3 flex items-center justify-between">
            <button type="button" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-semibold text-slate-600">
              <Filter size={14} /> Filter
            </button>
            <span className="text-xs font-semibold text-slate-500">Showing {filteredCustomers.length} customers</span>
          </div>

          <div className="mt-4 space-y-2">
            {filteredCustomers.map((customer) => {
              const active = customer.id === selectedCustomer.id;
              return (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => setSelectedId(customer.id)}
                  className={`w-full rounded-2xl border px-3 py-3 text-left transition ${
                    active ? 'border-[#324bff] bg-[#f1f4ff] shadow-[inset_3px_0_0_#324bff]' : 'border-transparent bg-transparent hover:border-slate-200 hover:bg-[#f7f9fd]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#dfe6ff] text-xs font-bold text-[#324bff]">
                        {customer.name
                          .split(' ')
                          .map((part) => part[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <div>
                        <p className="text-[15px] font-bold text-slate-800">{customer.name}</p>
                        <p className="text-xs text-slate-500">{customer.phone}</p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        customer.tier === 'GOLD'
                          ? 'bg-amber-100 text-amber-700'
                          : customer.tier === 'PLATINUM'
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {customer.tier}
                    </span>
                  </div>
                  <p className={`mt-2 text-right text-xl font-black tracking-tight ${customer.balance < 0 ? 'text-rose-500' : customer.balance > 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                    {customer.balance < 0 ? '-' : ''}₹{Math.abs(customer.balance).toLocaleString()}
                  </p>
                </button>
              );
            })}
            {filteredCustomers.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-500">No customers found.</div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700"
          >
            <Plus size={14} /> New Customer
          </button>
        </aside>

        <div className="space-y-4 p-4">
          <section className="grid gap-4 xl:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between">
                <div className="flex gap-3">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#324bff] text-xl font-bold text-white">
                    {selectedCustomer.name
                      .split(' ')
                      .map((part) => part[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <div>
                    <p className="text-4xl leading-8 font-black tracking-tight text-slate-900">{selectedCustomer.name}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-sm text-slate-500">
                      <MapPin size={14} /> {selectedCustomer.city}
                    </p>
                    <p className="mt-2 rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-500">ID: #CUST-{selectedCustomer.id.slice(-4)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openEditCustomer}
                  disabled={!selectedCustomer.id}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-45"
                >
                  Edit
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Mobile</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{selectedCustomer.phone}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Email</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-800">{selectedCustomer.email}</p>
                </div>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-500">LOYALTY POINTS</p>
              <div className="mt-2 flex items-start justify-between">
                <p className="text-6xl leading-none font-black tracking-tight text-slate-900">{selectedCustomer.points.toLocaleString()}</p>
                <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">{selectedCustomer.tier} Tier</span>
              </div>
              <p className="mt-2 text-sm text-slate-500">Value: ₹{(selectedCustomer.points * 10).toLocaleString()} (100 = 1pt)</p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={redeemPoints}
                  disabled={saving}
                  className="h-11 flex-1 rounded-xl bg-[#324bff] text-sm font-semibold text-white shadow-[0_8px_18px_rgba(50,75,255,0.3)] disabled:opacity-50"
                >
                  Redeem
                </button>
                <button type="button" className="h-11 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600">
                  View History
                </button>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-500">CREDIT UTILIZATION</p>
              <p className="mt-2 text-5xl leading-none font-black tracking-tight text-rose-500">{money(usedCredit)}</p>
              <p className="mt-1 text-sm text-slate-500">outstanding</p>
              <div className="mt-3 h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${usedCreditPct}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-500">{usedCreditPct.toFixed(1)}% Used</span>
                <span className="text-emerald-600">{money(availableCredit)} Available</span>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Next billing cycle: <span className="font-semibold text-slate-600">{nextBillingCycle}</span>{' '}
                <button type="button" className="font-semibold text-[#324bff]">
                  Increase Limit
                </button>
              </p>
            </article>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.6fr_0.7fr]">
            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="text-3xl leading-none font-black tracking-tight text-slate-900">Purchase History</h3>
                <button type="button" className="text-sm font-semibold text-[#324bff]">
                  View All
                </button>
              </div>
              <table className="min-w-full">
                <thead className="bg-[#f7f9fd]">
                  <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPurchases.map((purchase) => (
                    <tr key={purchase.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 text-sm font-semibold text-[#324bff]">{purchase.id}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{purchase.date}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{purchase.items}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-slate-900">₹{purchase.amount.toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            purchase.status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {purchase.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {selectedPurchases.length === 0 ? (
                    <tr className="border-t border-slate-100">
                      <td colSpan={5} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                        No purchase history for selected customer.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-3xl leading-none font-black tracking-tight text-slate-900">Loyalty Log</h3>
              <div className="mt-3 space-y-3">
                {selectedLoyalty.map((event) => (
                  <div key={event.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full ${event.points >= 0 ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'}`}>
                      {event.points >= 0 ? '+' : '-'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{event.label}</p>
                      <p className="text-xs text-slate-500">{event.date}</p>
                    </div>
                    <p className={`text-sm font-bold ${event.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {event.points >= 0 ? '+' : ''}
                      {event.points} pts
                    </p>
                  </div>
                ))}
                {selectedLoyalty.length === 0 ? <div className="rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-500">No loyalty activity yet.</div> : null}
              </div>
            </article>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.6fr_0.7fr]">
            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-3xl leading-none font-black tracking-tight text-slate-900">Credit Ledger Snapshot</h3>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {selectedLedger.map((entry) => (
                  <div key={entry.id} className={`rounded-2xl p-4 ${entry.type === 'DEBIT' ? 'bg-rose-50' : 'bg-emerald-50'}`}>
                    <p className={`text-xs font-semibold uppercase tracking-[0.1em] ${entry.type === 'DEBIT' ? 'text-rose-500' : 'text-emerald-600'}`}>{entry.type} ENTRY</p>
                    <p className="mt-2 text-sm text-slate-600">{entry.ref}</p>
                    <p className={`mt-2 text-2xl font-black tracking-tight ${entry.type === 'DEBIT' ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {entry.type === 'DEBIT' ? '-' : '+'}
                      {money(entry.amount)}
                    </p>
                  </div>
                ))}
                {selectedLedger.length === 0 ? <div className="rounded-2xl bg-slate-50 p-4 text-sm font-medium text-slate-500">No credit ledger entries yet.</div> : null}
              </div>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-slate-500">Net Outstanding</p>
              <p className={`mt-2 text-5xl leading-none font-black tracking-tight ${outstandingAmount > 0 ? 'text-rose-500' : 'text-emerald-600'}`}>{money(outstandingAmount)}</p>
              <button
                type="button"
                onClick={openSettleModal}
                disabled={saving || outstandingAmount <= 0}
                className="mt-4 h-12 w-full rounded-xl bg-[#324bff] text-sm font-semibold text-white shadow-[0_8px_18px_rgba(50,75,255,0.3)] disabled:opacity-50"
              >
                Settle Outstanding
              </button>
            </article>
          </section>
        </div>
      </section>

      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="New Customer" maxWidth="max-w-lg">
        <div className="space-y-3">
          {[
            ['Name', 'name'],
            ['Phone', 'phone'],
            ['Email', 'email'],
            ['City', 'city'],
          ].map(([label, field]) => (
            <label key={field} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>
              <input
                value={newCustomer[field as keyof typeof newCustomer] as string}
                onChange={(e) => setNewCustomer((prev) => ({ ...prev, [field]: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
              />
            </label>
          ))}

          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Tier</span>
            <select
              value={newCustomer.tier}
              onChange={(e) => setNewCustomer((prev) => ({ ...prev, tier: e.target.value as CustomerTier }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="SILVER">SILVER</option>
              <option value="GOLD">GOLD</option>
              <option value="PLATINUM">PLATINUM</option>
            </select>
          </label>

          <button
            type="button"
            onClick={addCustomer}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#324bff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Create Customer
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit Customer"
        maxWidth="max-w-lg"
      >
        <div className="space-y-3">
          {[
            ['Name', 'name'],
            ['Phone', 'phone'],
            ['Email', 'email'],
            ['City', 'city'],
          ].map(([label, field]) => (
            <label key={field} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>
              <input
                value={editCustomer[field as keyof typeof editCustomer]}
                onChange={(e) => setEditCustomer((prev) => ({ ...prev, [field]: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
              />
            </label>
          ))}

          <button
            type="button"
            onClick={saveCustomerProfile}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#324bff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Save Changes
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={showSettleModal}
        onClose={() => {
          setShowSettleModal(false);
          setSettleAmount('');
          setSettleMode('Cash');
        }}
        title="Settle Outstanding"
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Customer: <span className="font-semibold text-slate-800">{selectedCustomer.name}</span>
          </p>
          <p className="text-sm text-slate-600">
            Current Outstanding:{' '}
            <span className="font-semibold text-rose-500">{money(outstandingAmount)}</span>
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Settlement Amount</span>
            <input
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
            />
          </label>

          <div>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Payment Mode</span>
            <div className="grid grid-cols-3 gap-2">
              {(['Cash', 'UPI', 'Card'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSettleMode(mode)}
                  className={`h-10 rounded-xl border text-xs font-semibold ${
                    settleMode === mode ? 'border-[#324bff] bg-[#324bff] text-white' : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={settleOutstanding}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#324bff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Confirm Settlement
          </button>
        </div>
      </Modal>
    </main>
  );
}
