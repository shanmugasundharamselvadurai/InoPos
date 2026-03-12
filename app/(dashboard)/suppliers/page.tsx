'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, Building2, Plus, Search } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { createSupplier, getSuppliersSnapshot, recordSupplierPayment } from '@/lib/actions/suppliers';

type Vendor = {
  id: string;
  name: string;
  city: string;
  contact: string;
  outstanding: number;
  dueDays: number;
};

type Invoice = {
  id: string;
  vendorId: string;
  date: string;
  description: string;
  amount: number;
  status: 'Paid' | 'Pending' | 'Overdue';
  paymentMode: 'Bank' | 'UPI' | 'Cash';
};

function money(value: number) {
  return `₹${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function toInvoiceDate(value: string | null | undefined) {
  if (!value) return new Date().toLocaleDateString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString();
}

export default function SuppliersPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState('');

  const [query, setQuery] = useState('');
  const [showAddVendorModal, setShowAddVendorModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('1000');

  const [newVendor, setNewVendor] = useState({
    name: '',
    city: '',
    contact: '',
    outstanding: '0',
  });

  async function loadSnapshot(preferredVendorId?: string) {
    setLoading(true);
    const result = await getSuppliersSnapshot();

    if (!result.success) {
      setBanner(result.error ?? 'Failed to load supplier data from backend.');
      setLoading(false);
      return;
    }

    const payload = (result.data ?? { suppliers: [], invoices: [], backendReady: false }) as {
      suppliers?: Array<Record<string, unknown>>;
      invoices?: Array<Record<string, unknown>>;
      backendReady?: boolean;
    };

    const backendSuppliers = (payload.suppliers ?? []).map((row, index) => ({
      id: String(row.id ?? `v-${index + 1}`),
      name: String(row.name ?? 'Supplier'),
      city: String(row.city ?? 'Chennai'),
      contact: String(row.contact ?? '+91 90000 00000'),
      outstanding: Number(row.outstanding_balance ?? 0),
      dueDays: Number(row.due_days ?? 2),
    })) satisfies Vendor[];

    const backendInvoices = (payload.invoices ?? []).map((row, index) => ({
      id: String(row.invoice_code ?? row.id ?? `INV-SUP-${index + 1}`),
      vendorId: String(row.supplier_id ?? ''),
      date: toInvoiceDate(String(row.invoice_date ?? row.created_at ?? '')),
      description: String(row.description ?? 'Payment posted'),
      amount: Number(row.amount ?? 0),
      status: String(row.status ?? 'Pending') === 'Paid' ? 'Paid' : String(row.status ?? 'Pending') === 'Overdue' ? 'Overdue' : 'Pending',
      paymentMode: String(row.payment_mode ?? 'Bank') === 'UPI' ? 'UPI' : String(row.payment_mode ?? 'Bank') === 'Cash' ? 'Cash' : 'Bank',
    })) satisfies Invoice[];

    setVendors(backendSuppliers);
    setInvoices(backendInvoices);

    if (backendSuppliers.length === 0) {
      setSelectedVendorId('');
    } else if (preferredVendorId && backendSuppliers.some((vendor) => vendor.id === preferredVendorId)) {
      setSelectedVendorId(preferredVendorId);
    } else if (!backendSuppliers.some((vendor) => vendor.id === selectedVendorId)) {
      setSelectedVendorId(backendSuppliers[0].id);
    }

    if (!payload.backendReady) {
      setBanner('Suppliers backend tables are not deployed yet. Run suppliers SQL migration for DB mode.');
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredVendors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors.filter((vendor) => q.length === 0 || vendor.name.toLowerCase().includes(q) || vendor.city.toLowerCase().includes(q));
  }, [query, vendors]);

  const totalOutstanding = useMemo(() => vendors.reduce((sum, vendor) => sum + vendor.outstanding, 0), [vendors]);
  const overdueCount = useMemo(() => vendors.filter((vendor) => vendor.dueDays < 0).length, [vendors]);
  const pendingInvoices = useMemo(() => invoices.filter((invoice) => invoice.status !== 'Paid').length, [invoices]);

  const selectedVendor = useMemo(() => vendors.find((vendor) => vendor.id === selectedVendorId) ?? vendors[0] ?? null, [selectedVendorId, vendors]);
  const selectedVendorInvoices = useMemo(() => invoices.filter((invoice) => invoice.vendorId === (selectedVendor?.id ?? '')), [invoices, selectedVendor?.id]);

  async function addVendor() {
    if (!newVendor.name.trim()) return;
    setSaving(true);
    const result = await createSupplier({
      name: newVendor.name.trim(),
      city: newVendor.city.trim(),
      contact: newVendor.contact.trim(),
      outstanding: Number(newVendor.outstanding || 0),
    });
    setSaving(false);

    if (!result.success && result.error) {
      setBanner(result.error);
      return;
    } else {
      setBanner('Vendor added successfully.');
    }

    const id = String((result.data as Record<string, unknown> | undefined)?.id ?? '');
    await loadSnapshot(id || undefined);
    setShowAddVendorModal(false);
    setNewVendor({ name: '', city: '', contact: '', outstanding: '0' });
  }

  async function recordPayment() {
    if (!selectedVendor?.id) return;
    const amount = Number(paymentAmount || 0);
    if (amount <= 0) return;

    setSaving(true);
    const result = await recordSupplierPayment({
      supplierId: selectedVendor.id,
      amount,
      mode: 'Bank',
    });
    setSaving(false);
    if (!result.success && result.error) {
      setBanner(result.error);
      return;
    } else {
      setBanner('Supplier payment posted.');
    }

    await loadSnapshot(selectedVendor.id);
    setShowPaymentModal(false);
  }

  return (
    <main className="min-h-screen bg-[#f2f4f8]">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex h-[74px] items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef1ff] text-[#304bff]">E</div>
            <p className="text-3xl font-black tracking-tight text-[#304bff]">
              ERP<span className="text-slate-800">System</span>
            </p>
          </div>
          <button type="button" className="relative h-10 w-10 rounded-xl border border-slate-200 bg-white text-slate-500">
            <Bell size={16} className="mx-auto" />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
          </button>
        </div>
      </header>

      <section className="grid min-h-[calc(100vh-74px)] grid-cols-[190px_1fr]">
        <aside className="border-r border-slate-200 bg-white p-3">
          <nav className="space-y-1.5">
            {['Dashboard', 'Sales', 'Inventory', 'Expenses', 'Vendors', 'Reports'].map((item) => (
              <button
                key={item}
                type="button"
                className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold ${
                  item === 'Vendors' ? 'bg-[#eef1ff] text-[#304bff]' : 'text-slate-500'
                }`}
              >
                <Building2 size={15} />
                {item}
              </button>
            ))}
          </nav>
        </aside>

        <div className="space-y-4 p-4">
          {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading suppliers...</div> : null}
          {banner ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">{banner}</div> : null}

          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Vendor Management</h1>
              <p className="mt-1 text-sm text-slate-500">Payables, supplier health, and invoice reconciliation.</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPaymentModal(true)}
                disabled={saving || !selectedVendor}
                className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"
              >
                Record Payment
              </button>
              <button
                type="button"
                onClick={() => setShowAddVendorModal(true)}
                disabled={saving}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#304bff] px-4 text-sm font-semibold text-white shadow-[0_10px_18px_rgba(48,75,255,0.3)]"
              >
                <Plus size={14} /> Add Vendor
              </button>
            </div>
          </div>

          <section className="grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Total Outstanding</p>
              <p className="mt-2 text-5xl leading-none font-black tracking-tight text-slate-900">{money(totalOutstanding)}</p>
            </article>
            <article className="rounded-2xl border border-amber-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-600">Pending Invoices</p>
              <p className="mt-2 text-5xl leading-none font-black tracking-tight text-amber-600">{pendingInvoices}</p>
            </article>
            <article className="rounded-2xl border border-rose-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-rose-600">Overdue Vendors</p>
              <p className="mt-2 text-5xl leading-none font-black tracking-tight text-rose-600">{overdueCount}</p>
            </article>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.6fr_0.7fr]">
            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Vendor Ledger</h2>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                  <Search size={15} className="text-slate-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search vendors..."
                    className="h-9 bg-transparent text-sm font-medium text-slate-700 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <table className="min-w-full">
                <thead className="bg-[#f7f9fd]">
                  <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Outstanding</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVendors.map((vendor) => (
                    <tr key={vendor.id} className="border-t border-slate-100">
                      <td className="px-4 py-3">
                        <p className="text-sm font-semibold text-slate-800">{vendor.name}</p>
                        <p className="text-xs text-slate-500">{vendor.city}</p>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{vendor.contact}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-slate-900">{money(vendor.outstanding)}</td>
                      <td className={`px-4 py-3 text-sm font-semibold ${vendor.dueDays < 0 ? 'text-rose-600' : vendor.dueDays <= 2 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {vendor.dueDays < 0 ? `Overdue (${Math.abs(vendor.dueDays)}d)` : `Due in ${vendor.dueDays}d`}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVendorId(vendor.id);
                            setShowPaymentModal(true);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                        >
                          Pay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>

            <article className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-3xl leading-none font-black tracking-tight text-slate-900">Vendor Balances</h3>
              {vendors.map((vendor) => (
                <button
                  key={vendor.id}
                  type="button"
                  onClick={() => setSelectedVendorId(vendor.id)}
                  className={`w-full rounded-xl border p-3 text-left ${vendor.id === selectedVendor?.id ? 'border-[#304bff] bg-[#f2f5ff]' : 'border-slate-200 bg-white'}`}
                >
                  <p className="text-sm font-semibold text-slate-800">{vendor.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{vendor.city}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-800">{money(vendor.outstanding)}</p>
                    <p className={`text-xs font-semibold ${vendor.dueDays < 0 ? 'text-rose-600' : vendor.dueDays <= 2 ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {vendor.dueDays < 0 ? 'Overdue' : 'Normal'}
                    </p>
                  </div>
                </button>
              ))}
              {vendors.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-600">No vendors found.</div>
              ) : null}
            </article>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-3xl leading-none font-black tracking-tight text-slate-900">Recent Invoices ({selectedVendor?.name ?? 'No Vendor'})</h3>
            <table className="mt-3 min-w-full">
              <thead className="bg-[#f7f9fd]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <th className="px-3 py-2.5">Invoice</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Description</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Mode</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {selectedVendorInvoices.map((invoice) => (
                  <tr key={invoice.id} className="border-t border-slate-100">
                    <td className="px-3 py-2.5 text-sm font-semibold text-[#304bff]">{invoice.id}</td>
                    <td className="px-3 py-2.5 text-sm text-slate-600">{invoice.date}</td>
                    <td className="px-3 py-2.5 text-sm text-slate-700">{invoice.description}</td>
                    <td className="px-3 py-2.5 text-sm font-semibold text-slate-800">{money(invoice.amount)}</td>
                    <td className="px-3 py-2.5 text-sm text-slate-600">{invoice.paymentMode}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          invoice.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-700'
                            : invoice.status === 'Pending'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {invoice.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {selectedVendorInvoices.length === 0 ? (
                  <tr className="border-t border-slate-100">
                    <td colSpan={6} className="px-3 py-5 text-center text-sm font-medium text-slate-500">
                      No invoices available for selected vendor.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </section>
        </div>
      </section>

      <Modal isOpen={showAddVendorModal} onClose={() => setShowAddVendorModal(false)} title="Add Vendor" maxWidth="max-w-md">
        <div className="space-y-3">
          {[
            ['Vendor Name', 'name'],
            ['City', 'city'],
            ['Contact', 'contact'],
            ['Outstanding', 'outstanding'],
          ].map(([label, field]) => (
            <label key={field} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>
              <input
                value={newVendor[field as keyof typeof newVendor]}
                onChange={(e) => setNewVendor((prev) => ({ ...prev, [field]: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
              />
            </label>
          ))}
          <button type="button" onClick={() => void addVendor()} disabled={saving} className="h-11 w-full rounded-xl bg-[#304bff] text-sm font-semibold text-white disabled:opacity-50">
            {saving ? 'Saving...' : 'Create Vendor'}
          </button>
        </div>
      </Modal>

      <Modal isOpen={showPaymentModal} onClose={() => setShowPaymentModal(false)} title="Record Vendor Payment" maxWidth="max-w-md">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Vendor: <span className="font-semibold text-slate-800">{selectedVendor?.name ?? '-'}</span>
          </p>
          <p className="text-sm text-slate-600">
            Current Outstanding: <span className="font-semibold text-rose-600">{money(selectedVendor?.outstanding ?? 0)}</span>
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Payment Amount</span>
            <input
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
            />
          </label>
          <button type="button" onClick={() => void recordPayment()} disabled={saving || !selectedVendor} className="h-11 w-full rounded-xl bg-[#304bff] text-sm font-semibold text-white disabled:opacity-50">
            {saving ? 'Saving...' : 'Confirm Payment'}
          </button>
        </div>
      </Modal>
    </main>
  );
}
