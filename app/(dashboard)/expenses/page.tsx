'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  CreditCard,
  LayoutDashboard,
  Plus,
  Search,
  ShoppingCart,
  Truck,
  Wallet,
} from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { createExpense as createExpenseAction, getExpenses } from '@/lib/actions/expense';

type ExpenseCategory = 'Rent' | 'Salaries' | 'Utilities' | 'Misc';
type ExpenseStatus = 'Paid' | 'Pending';
type PaymentMode = 'Bank' | 'UPI' | 'Cash' | 'Card';

type ExpenseRow = {
  id: string;
  date: string;
  description: string;
  vendor: string;
  category: ExpenseCategory;
  amount: number;
  payment: PaymentMode;
  status: ExpenseStatus;
};

type VendorBalance = {
  id: string;
  name: string;
  outstanding: number;
  dueDays: number;
};

function money(value: number) {
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dateLabel(value: string) {
  const d = new Date(value);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function inferExpenseCategory(title: string): ExpenseCategory {
  const value = title.toLowerCase();
  if (value.includes('rent') || value.includes('lease')) return 'Rent';
  if (value.includes('salary') || value.includes('payroll') || value.includes('bonus')) return 'Salaries';
  if (value.includes('utility') || value.includes('electric') || value.includes('water')) return 'Utilities';
  return 'Misc';
}

function buildVendorBalances(expenseRows: ExpenseRow[]): VendorBalance[] {
  const pending = expenseRows.filter((row) => row.status === 'Pending');
  const byVendor = new Map<string, number>();
  pending.forEach((row) => {
    const vendor = row.vendor || 'Internal';
    byVendor.set(vendor, (byVendor.get(vendor) ?? 0) + row.amount);
  });
  return Array.from(byVendor.entries())
    .map(([name, outstanding], index) => ({
      id: `v-${index + 1}`,
      name,
      outstanding,
      dueDays: 7,
    }))
    .sort((a, b) => b.outstanding - a.outstanding);
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [vendorBalances, setVendorBalances] = useState<VendorBalance[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All Categories' | ExpenseCategory>('All Categories');
  const [period, setPeriod] = useState<'This Month' | 'All Time'>('This Month');
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [newExpense, setNewExpense] = useState({
    date: new Date().toISOString().slice(0, 10),
    description: '',
    vendor: '',
    category: 'Misc' as ExpenseCategory,
    amount: '0',
    payment: 'Bank' as PaymentMode,
    status: 'Paid' as ExpenseStatus,
  });

  async function loadExpensesWorkspace() {
    setLoading(true);
    const result = await getExpenses();
    if (result.success && Array.isArray(result.data)) {
      const mapped = (result.data as Array<Record<string, unknown>>).map((row, index) => {
        const id = String(row.id ?? `EXP-${index + 1}`);
        const createdAt = String(row.created_at ?? new Date().toISOString());
        const title = String(row.title ?? 'Expense');
        const rawDate = String((row as { txn_date?: string }).txn_date ?? '');
        const dbCategory = String((row as { category?: string }).category ?? '').toLowerCase();
        const dbPayment = String((row as { payment_mode?: string }).payment_mode ?? '').toLowerCase();
        const dbStatus = String((row as { status?: string }).status ?? '').toLowerCase();
        const vendor = String((row as { vendor?: string }).vendor ?? '').trim() || 'Internal';

        let category: ExpenseCategory;
        if (dbCategory === 'rent') category = 'Rent';
        else if (dbCategory === 'salaries') category = 'Salaries';
        else if (dbCategory === 'utilities') category = 'Utilities';
        else if (dbCategory === 'misc') category = 'Misc';
        else category = inferExpenseCategory(title);

        let payment: PaymentMode;
        if (dbPayment === 'upi') payment = 'UPI';
        else if (dbPayment === 'cash') payment = 'Cash';
        else if (dbPayment === 'card') payment = 'Card';
        else payment = 'Bank';

        const status: ExpenseStatus = dbStatus === 'pending' ? 'Pending' : 'Paid';

        return {
          id,
          date: (rawDate || createdAt).slice(0, 10),
          description: title,
          vendor,
          category,
          amount: Number(row.amount ?? 0),
          payment,
          status,
        } satisfies ExpenseRow;
      });
      setExpenses(mapped);
      setVendorBalances(buildVendorBalances(mapped));
    } else if (!result.success) {
      setMessage(result.error ?? 'Failed to load expenses.');
    }
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadExpenses() {
      await loadExpensesWorkspace();
      if (cancelled) return;
    }

    void loadExpenses();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenses.filter((expense) => {
      const matchText =
        q.length === 0 ||
        expense.description.toLowerCase().includes(q) ||
        expense.vendor.toLowerCase().includes(q) ||
        expense.id.toLowerCase().includes(q);
      const matchCategory = category === 'All Categories' || expense.category === category;
      const expenseDate = new Date(expense.date);
      const now = new Date();
      const matchMonth =
        period === 'All Time' ||
        (expenseDate.getFullYear() === now.getFullYear() && expenseDate.getMonth() === now.getMonth());
      return matchText && matchCategory && matchMonth;
    });
  }, [expenses, query, category, period]);

  const totalSpend = useMemo(() => filtered.reduce((sum, expense) => sum + expense.amount, 0), [filtered]);
  const allocatedBudget = 50000;
  const usedPercent = Math.min(100, (totalSpend / allocatedBudget) * 100);

  const breakdown = useMemo(() => {
    const buckets: Record<ExpenseCategory, number> = {
      Rent: 0,
      Salaries: 0,
      Utilities: 0,
      Misc: 0,
    };

    filtered.forEach((expense) => {
      buckets[expense.category] += expense.amount;
    });

    const safeTotal = Math.max(1, totalSpend);
    return [
      { label: 'Rent', color: '#2242ff', value: buckets.Rent, percent: Math.round((buckets.Rent / safeTotal) * 100) },
      { label: 'Salaries', color: '#f97316', value: buckets.Salaries, percent: Math.round((buckets.Salaries / safeTotal) * 100) },
      { label: 'Utilities', color: '#22c55e', value: buckets.Utilities, percent: Math.round((buckets.Utilities / safeTotal) * 100) },
      { label: 'Misc', color: '#94a3b8', value: buckets.Misc, percent: Math.round((buckets.Misc / safeTotal) * 100) },
    ];
  }, [filtered, totalSpend]);

  const ringStyle = useMemo(() => {
    let cursor = 0;
    const stops = breakdown.map((item) => {
      const start = cursor;
      cursor += item.percent;
      return `${item.color} ${start}% ${cursor}%`;
    });
    return { background: `conic-gradient(${stops.join(', ')})` };
  }, [breakdown]);

  async function createExpense() {
    if (!newExpense.description.trim() || Number(newExpense.amount) <= 0) return;

    setSaving(true);
    const response = await createExpenseAction({
      title: newExpense.description.trim(),
      amount: Number(newExpense.amount),
      vendor: newExpense.vendor.trim() || undefined,
      category: newExpense.category,
      payment: newExpense.payment,
      status: newExpense.status,
      date: newExpense.date,
    });
    setSaving(false);
    if (!response.success && response.error) {
      setMessage(response.error);
      return;
    }

    await loadExpensesWorkspace();
    setMessage('Expense recorded successfully.');

    setShowRecordModal(false);
    setNewExpense({
      date: new Date().toISOString().slice(0, 10),
      description: '',
      vendor: '',
      category: 'Misc',
      amount: '0',
      payment: 'Bank',
      status: 'Paid',
    });
  }

  function statusTone(status: ExpenseStatus) {
    return status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700';
  }

  function categoryTone(categoryValue: ExpenseCategory) {
    if (categoryValue === 'Rent') return 'bg-blue-100 text-blue-700';
    if (categoryValue === 'Salaries') return 'bg-orange-100 text-orange-700';
    if (categoryValue === 'Utilities') return 'bg-violet-100 text-violet-700';
    return 'bg-slate-100 text-slate-600';
  }

  return (
    <main className="min-h-screen bg-[#f2f4f8]">
      <div className="grid min-h-screen grid-cols-[190px_1fr]">
        <aside className="border-r border-slate-200 bg-white px-3 py-4">
          <div className="mb-6 flex items-center gap-2 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2242ff] text-sm font-bold text-white">E</div>
            <p className="text-[31px] leading-none font-black tracking-tight text-[#2242ff]">
              ERP<span className="text-slate-800">System</span>
            </p>
          </div>

          <nav className="space-y-1">
            {[
              { key: 'Dashboard', icon: LayoutDashboard },
              { key: 'Sales', icon: ShoppingCart },
              { key: 'Inventory', icon: Boxes },
              { key: 'Expenses', icon: Wallet },
              { key: 'Vendors', icon: Truck },
              { key: 'Reports', icon: BarChart3 },
            ].map((item) => {
              const active = item.key === 'Expenses';
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold ${active ? 'bg-[#ecefff] text-[#2242ff]' : 'text-slate-500'}`}
                >
                  <item.icon size={15} />
                  {item.key}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto" />
          <div className="mt-10 rounded-xl border border-slate-200 bg-[#f8fafc] p-3">
            <p className="text-sm font-bold text-slate-700">Alex Johnson</p>
            <p className="text-xs text-slate-500">Finance Manager</p>
          </div>
        </aside>

        <section className="space-y-4 p-5">
          <header className="flex items-start justify-between">
            <div>
              <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Expense Management</h1>
              <p className="mt-1 text-sm font-medium text-slate-500">Finance &gt; Expenses</p>
            </div>
            <button
              type="button"
              onClick={() => setShowRecordModal(true)}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2242ff] px-5 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(34,66,255,0.32)]"
            >
              <Plus size={15} /> Record Expense
            </button>
          </header>
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading expenses...</div>
          ) : null}
          {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}

          <section className="grid gap-4 xl:grid-cols-[1.65fr_0.85fr]">
            <article className="rounded-3xl border border-slate-200 bg-white p-5">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <p className="text-sm font-semibold text-slate-500">Total Monthly Spend</p>
                  <p className="mt-1 text-6xl leading-none font-black tracking-tight text-slate-900">{money(totalSpend)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-500">Allocated Budget</p>
                  <p className="mt-1 text-6xl leading-none font-black tracking-tight text-slate-900">{money(allocatedBudget)}</p>
                </div>
              </div>
              <div className="mt-5 h-3 rounded-full bg-slate-100">
                <div className="h-3 rounded-full bg-[#2242ff]" style={{ width: `${usedPercent}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>$0</span>
                <span>{usedPercent.toFixed(1)}% Utilized</span>
                <span>$50k</span>
              </div>
            </article>

            <article className="rounded-3xl border border-slate-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">Spend Breakdown</p>
              <div className="mt-2 flex items-center justify-center">
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full" style={ringStyle}>
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-xs font-bold text-slate-500">OCT</div>
                </div>
              </div>
              <div className="mt-3 space-y-1.5">
                {breakdown.map((item) => (
                  <p key={item.label} className="flex items-center justify-between text-sm font-medium text-slate-600">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      {item.label} ({item.percent}%)
                    </span>
                  </p>
                ))}
              </div>
            </article>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.65fr_0.45fr]">
            <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Expense Ledger</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                    <Search size={15} className="text-slate-400" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search expenses..."
                      className="w-[170px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                    />
                  </div>

                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value as 'All Categories' | ExpenseCategory)}
                    className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
                  >
                    <option>All Categories</option>
                    <option>Rent</option>
                    <option>Salaries</option>
                    <option>Utilities</option>
                    <option>Misc</option>
                  </select>

                  <select
                    value={period}
                    onChange={(event) => setPeriod(event.target.value as 'This Month' | 'All Time')}
                    className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
                  >
                    <option>This Month</option>
                    <option>All Time</option>
                  </select>
                </div>
              </div>

              <table className="min-w-full">
                <thead className="bg-[#f8fafe]">
                  <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-sm font-semibold text-slate-500">
                        No expenses found.
                      </td>
                    </tr>
                  ) : null}
                  {filtered.map((expense) => (
                    <tr key={expense.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 text-sm text-slate-500">{dateLabel(expense.date)}</td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-semibold text-slate-800">{expense.description}</p>
                        <p className="text-xs text-slate-500">{expense.vendor}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${categoryTone(expense.category)}`}>{expense.category}</span>
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-slate-800">{money(expense.amount)}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{expense.payment}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(expense.status)}`}>{expense.status}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">▤</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>

            <article className="rounded-3xl border border-slate-200 bg-white p-4">
              <h3 className="text-2xl leading-none font-black tracking-tight text-slate-900">Vendor Balances</h3>
              <p className="mt-1 text-xs text-slate-500">Outstanding payments to suppliers</p>
              <div className="mt-3 space-y-2.5">
                {vendorBalances.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-500">No pending vendor balances.</div> : null}
                {vendorBalances.map((vendor) => (
                  <div key={vendor.id} className="rounded-2xl border border-slate-200 bg-white p-3">
                    <p className="text-sm font-semibold text-slate-800">{vendor.name}</p>
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <p className="font-bold text-slate-900">{money(vendor.outstanding)}</p>
                      <p className={`text-xs font-semibold ${vendor.dueDays < 0 ? 'text-rose-600' : vendor.dueDays <= 2 ? 'text-amber-600' : 'text-slate-500'}`}>
                        {vendor.dueDays < 0 ? `Overdue (${Math.abs(vendor.dueDays)}d)` : `Due in ${vendor.dueDays}d`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>
        </section>
      </div>

      <Modal isOpen={showRecordModal} onClose={() => setShowRecordModal(false)} title="Record Expense" maxWidth="max-w-lg">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Date</span>
            <input
              type="date"
              value={newExpense.date}
              onChange={(event) => setNewExpense((prev) => ({ ...prev, date: event.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2242ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Amount</span>
            <input
              type="number"
              value={newExpense.amount}
              onChange={(event) => setNewExpense((prev) => ({ ...prev, amount: event.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2242ff]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Description</span>
            <input
              value={newExpense.description}
              onChange={(event) => setNewExpense((prev) => ({ ...prev, description: event.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2242ff]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Vendor</span>
            <input
              value={newExpense.vendor}
              onChange={(event) => setNewExpense((prev) => ({ ...prev, vendor: event.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2242ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Category</span>
            <select
              value={newExpense.category}
              onChange={(event) => setNewExpense((prev) => ({ ...prev, category: event.target.value as ExpenseCategory }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2242ff]"
            >
              <option>Rent</option>
              <option>Salaries</option>
              <option>Utilities</option>
              <option>Misc</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Payment</span>
            <select
              value={newExpense.payment}
              onChange={(event) => setNewExpense((prev) => ({ ...prev, payment: event.target.value as PaymentMode }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2242ff]"
            >
              <option>Bank</option>
              <option>UPI</option>
              <option>Cash</option>
              <option>Card</option>
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Status</span>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {(['Paid', 'Pending'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setNewExpense((prev) => ({ ...prev, status: value }))}
                  className={`h-9 rounded-lg text-sm font-semibold ${newExpense.status === value ? 'bg-[#2242ff] text-white' : 'text-slate-600'}`}
                >
                  {value}
                </button>
              ))}
            </div>
          </label>
        </div>
        <button
          type="button"
          onClick={createExpense}
          disabled={saving}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2242ff] text-sm font-semibold text-white shadow-[0_10px_24px_rgba(34,66,255,0.32)] disabled:opacity-50"
        >
          <CreditCard size={15} />
          {saving ? 'Saving...' : 'Save Expense'}
        </button>
      </Modal>
    </main>
  );
}
