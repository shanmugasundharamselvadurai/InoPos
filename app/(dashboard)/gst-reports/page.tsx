'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarDays, Check, CircleAlert, CircleCheck, Download, Search } from 'lucide-react';
import { getGstSummary, markGstInvoiceVerified, payGstDue, validateGstInvoices } from '@/lib/actions/gst';

type GstStatus = 'Verified' | 'Fix';

type GstInvoice = {
  id: string;
  saleId: string;
  date: string;
  customer: string;
  gstin: string;
  taxable: number;
  cgst: number;
  sgst: number;
  status: GstStatus;
  hsn: string;
  items: number;
};

function money(value: number) {
  return `₹ ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function compactMoney(value: number) {
  return `₹ ${(value / 100000).toFixed(2)}L`;
}

function dateLabel(raw: string) {
  const date = new Date(raw);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function GSTReportsPage() {
  const [rows, setRows] = useState<GstInvoice[]>([]);
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('Oct 2023');
  const [currentPage, setCurrentPage] = useState(1);
  const [message, setMessage] = useState('');
  const [lastSynced, setLastSynced] = useState('Today 10:45 AM');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [stats, setStats] = useState({
    b2bTaxable: 0,
    b2bTax: 0,
    b2bCount: 0,
    b2cTaxable: 0,
    b2cTax: 0,
    b2cCount: 0,
    hsnCodes: 0,
    totalItems: 0,
    errorCount: 0,
  });
  const [filing, setFiling] = useState({
    paid: false,
    paidAt: null as string | null,
    paymentRef: null as string | null,
    amount: 0,
  });

  const pageSize = 5;

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (!q) return true;
      return row.id.toLowerCase().includes(q) || row.customer.toLowerCase().includes(q) || row.gstin.toLowerCase().includes(q);
    });
  }, [rows, query]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const paginated = useMemo(() => filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize), [filteredRows, currentPage]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, row) => {
        acc.taxable += row.taxable;
        acc.tax += row.cgst + row.sgst;
        return acc;
      },
      { taxable: 0, tax: 0 }
    );
  }, [filteredRows]);

  const errorCount = stats.errorCount;

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      setLoading(true);
      const result = await getGstSummary(month);
      if (cancelled) return;

      if (result.success && result.data) {
        const payload = result.data as {
          rows?: Array<Record<string, unknown>>;
          b2bTaxable?: number;
          b2bTax?: number;
          b2bCount?: number;
          b2cTaxable?: number;
          b2cTax?: number;
          b2cCount?: number;
          hsnCodes?: number;
          totalItems?: number;
          errorCount?: number;
          filing?: Record<string, unknown>;
        };
        const backendRows = (payload.rows ?? []).map((row) => ({
          id: String(row.id ?? ''),
          saleId: String(row.saleId ?? ''),
          date: String(row.date ?? ''),
          customer: String(row.customer ?? 'Walk-in'),
          gstin: String(row.gstin ?? 'INVALID GSTIN'),
          taxable: Number(row.taxable ?? 0),
          cgst: Number(row.cgst ?? 0),
          sgst: Number(row.sgst ?? 0),
          status: String(row.status ?? 'Verified') === 'Fix' ? 'Fix' : 'Verified',
          hsn: String(row.hsn ?? '8471'),
          items: Number(row.items ?? 1),
        })) satisfies GstInvoice[];

        setStats({
          b2bTaxable: Number(payload.b2bTaxable ?? 0),
          b2bTax: Number(payload.b2bTax ?? 0),
          b2bCount: Number(payload.b2bCount ?? 0),
          b2cTaxable: Number(payload.b2cTaxable ?? 0),
          b2cTax: Number(payload.b2cTax ?? 0),
          b2cCount: Number(payload.b2cCount ?? 0),
          hsnCodes: Number(payload.hsnCodes ?? 0),
          totalItems: Number(payload.totalItems ?? 0),
          errorCount: Number(payload.errorCount ?? backendRows.filter((row) => row.status === 'Fix').length),
        });
        setFiling({
          paid: Boolean(payload.filing?.paid ?? false),
          paidAt: payload.filing?.paidAt ? String(payload.filing.paidAt) : null,
          paymentRef: payload.filing?.paymentRef ? String(payload.filing.paymentRef) : null,
          amount: Number(payload.filing?.amount ?? 0),
        });

        if (backendRows.length > 0) {
          setRows(backendRows);
          setCurrentPage(1);
          setLastSynced(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          setMessage('');
        } else {
          setRows([]);
          setCurrentPage(1);
          setMessage('No GST invoices found for selected period.');
        }
      } else {
        setMessage(result.error ?? 'Failed to load GST summary from backend.');
      }

      setLoading(false);
    }

    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [month, reloadKey]);

  function resetMessage(text: string) {
    setMessage(text);
    setTimeout(() => setMessage(''), 2600);
  }

  async function validateErrors() {
    setBusy(true);
    const result = await validateGstInvoices(month);
    setBusy(false);
    if (!result.success) {
      resetMessage(result.error ?? 'Failed to validate GST invoices.');
      return;
    }

    const payload = (result.data ?? {}) as Record<string, unknown>;
    const issues = Number(payload.issues ?? 0);
    const validated = Number(payload.validated ?? 0);
    setReloadKey((prev) => prev + 1);
    setLastSynced('Just now');
    resetMessage(issues > 0 ? `${validated} invoices validated. ${issues} still need fixes.` : `${validated} invoice(s) validated successfully.`);
  }

  function downloadCsv() {
    if (filteredRows.length === 0) {
      resetMessage('No invoices available for CSV export.');
      return;
    }

    const header = 'Invoice,Customer,GSTIN,Taxable,CGST,SGST,Total,Status\n';
    const body = filteredRows
      .map((row) => `${row.id},${row.customer},${row.gstin},${row.taxable},${row.cgst},${row.sgst},${row.taxable + row.cgst + row.sgst},${row.status}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'gstr1-export.csv';
    anchor.click();
    URL.revokeObjectURL(url);
    resetMessage('CSV export downloaded.');
  }

  function exportJson() {
    if (filteredRows.length === 0) {
      resetMessage('No invoices available for JSON export.');
      return;
    }

    const payload = {
      filingPeriod: month,
      generatedAt: new Date().toISOString(),
      invoices: filteredRows,
      totals,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'gstr1-export.json';
    anchor.click();
    URL.revokeObjectURL(url);
    resetMessage('GSTR-1 JSON exported.');
  }

  async function payNow() {
    setBusy(true);
    const result = await payGstDue(month);
    setBusy(false);
    if (!result.success) {
      resetMessage(result.error ?? 'Failed to record GST payment.');
      return;
    }
    const payload = (result.data ?? {}) as Record<string, unknown>;
    const paymentRef = String(payload.paymentRef ?? '');
    const amount = Number(payload.amount ?? totals.taxable + totals.tax);
    setReloadKey((prev) => prev + 1);
    setLastSynced('Just now');
    resetMessage(`GST payment recorded: ${paymentRef} (${money(amount)}).`);
  }

  async function markInvoiceFixed(saleId: string) {
    if (!saleId) return;
    setBusy(true);
    const result = await markGstInvoiceVerified(saleId);
    setBusy(false);
    if (!result.success) {
      resetMessage(result.error ?? 'Unable to update invoice status.');
      return;
    }
    setReloadKey((prev) => prev + 1);
    setLastSynced('Just now');
    resetMessage('Invoice marked as verified.');
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#070d27_0%,#0a1030_100%)] text-[#d7ddff]">
      <header className="border-b border-white/10 bg-[#0f1737]/80 px-4 py-2">
        <div className="flex h-10 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2539ff] text-xs font-bold text-white">G</div>
            <div>
              <p className="text-sm font-semibold text-white">GST Pro Filer</p>
              <p className="text-[11px] text-[#94a2d9]">Acme Solutions Pvt Ltd (27AAACA1234A1Z5)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#141e46] px-3 text-xs font-semibold text-[#c6cff8]">
              <CalendarDays size={14} />
              <select value={month} onChange={(event) => setMonth(event.target.value)} className="bg-transparent text-xs outline-none">
                <option>Oct 2023</option>
                <option>Sep 2023</option>
                <option>Aug 2023</option>
              </select>
            </label>
            <button type="button" className="relative h-9 w-9 rounded-full bg-[#151f49] text-[#9ba9dc]">
              <Bell size={14} className="mx-auto" />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500" />
            </button>
            <span className="h-9 w-9 rounded-full bg-[linear-gradient(145deg,#2545ff,#4a6bff)]" />
          </div>
        </div>
      </header>

      <section className="px-5 py-5">
        {loading ? <div className="mb-3 rounded-lg border border-white/10 bg-[#111a3c] px-3 py-2 text-sm font-semibold text-[#c8d3ff]">Loading GST summary...</div> : null}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-[#8493ca]">Dashboard &gt; Returns &gt; GSTR-1 Preparation</p>
            <h1 className="text-4xl leading-none font-black tracking-tight text-white">GSTR-1 Summary &amp; Export</h1>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
            Last Synced: {lastSynced}
          </div>
        </div>

        <section className="mt-4 grid gap-3 lg:grid-cols-3">
          <article className="rounded-2xl border border-white/10 bg-[#111a3c] p-4">
            <p className="text-sm font-semibold text-[#d0d8ff]">B2B Sales</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7f8dc7]">Taxable Value</p>
                <p className="mt-1 text-4xl leading-none font-black text-white">{compactMoney(stats.b2bTaxable)}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7f8dc7]">Total Tax</p>
                <p className="mt-1 text-3xl leading-none font-black text-[#2758ff]">{compactMoney(stats.b2bTax)}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-[#8f9cd2]">
              <p>Invoices: {stats.b2bCount}</p>
              <span className="rounded-full bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300">+12%</span>
            </div>
          </article>

          <article className="rounded-2xl border border-white/10 bg-[#111a3c] p-4">
            <p className="text-sm font-semibold text-[#d0d8ff]">B2C Sales</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7f8dc7]">Taxable Value</p>
                <p className="mt-1 text-4xl leading-none font-black text-white">{compactMoney(stats.b2cTaxable)}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7f8dc7]">Total Tax</p>
                <p className="mt-1 text-3xl leading-none font-black text-[#9948ff]">{compactMoney(stats.b2cTax)}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-[#8f9cd2]">
              <p>Invoices: {stats.b2cCount}</p>
              <p>Small &amp; Large</p>
            </div>
          </article>

          <article className="rounded-2xl border border-white/10 bg-[#111a3c] p-4">
            <p className="text-sm font-semibold text-[#d0d8ff]">HSN Summary</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7f8dc7]">Unique Codes</p>
                <p className="mt-1 text-4xl leading-none font-black text-white">{stats.hsnCodes}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7f8dc7]">Items</p>
                <p className="mt-1 text-3xl leading-none font-black text-[#f08a25]">{stats.totalItems}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-[#8f9cd2]">
              <p>Errors: {errorCount}</p>
              <span className="rounded-full bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300">{errorCount ? 'Needs Review' : 'Verified'}</span>
            </div>
          </article>
        </section>

        <section className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#111a3c]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 p-3">
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0f1737] px-3">
              <Search size={15} className="text-[#7380ba]" />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by GSTIN or invoice no..."
                className="h-10 min-w-[260px] bg-transparent text-sm text-[#d7ddff] outline-none placeholder:text-[#5f6ca4]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadCsv}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#121c42] px-3 text-sm font-semibold text-[#d5ddff]"
              >
                <Download size={14} />
                Download CSV
              </button>
              <button
                type="button"
                onClick={() => void validateErrors()}
                disabled={busy || loading}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-500/25 bg-[#2d2210] px-3 text-sm font-semibold text-amber-300 disabled:opacity-45"
              >
                <CircleAlert size={14} />
                Validate for Errors
              </button>
              <button
                type="button"
                onClick={exportJson}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2758ff] px-3 text-sm font-semibold text-white"
              >
                Export GSTR-1 JSON
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-[#121c44]">
                <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-[#7e8bc5]">
                  <th className="px-4 py-3">Date &amp; Inv No</th>
                  <th className="px-4 py-3">Customer Details</th>
                  <th className="px-4 py-3">Taxable Value</th>
                  <th className="px-4 py-3">CGST (9%)</th>
                  <th className="px-4 py-3">SGST (9%)</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((row) => {
                  const rowTotal = row.taxable + row.cgst + row.sgst;
                  const invalid = row.status === 'Fix';
                  return (
                    <tr key={row.id} className={`border-t border-white/10 ${invalid ? 'bg-rose-500/10 shadow-[inset_3px_0_0_#ef4444]' : ''}`}>
                      <td className="px-4 py-3">
                        <p className="text-sm font-semibold text-white">{row.id}</p>
                        <p className="text-xs text-[#7f8ec8]">{dateLabel(row.date)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-[#d3dcff]">{row.customer}</p>
                        <p className={`mt-1 inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${invalid ? 'bg-rose-500/20 text-rose-300' : 'bg-[#18254d] text-[#9cb0f2]'}`}>
                          {row.gstin}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-[#c5cef5]">{money(row.taxable)}</td>
                      <td className="px-4 py-3 text-sm font-medium text-[#c5cef5]">{money(row.cgst)}</td>
                      <td className="px-4 py-3 text-sm font-medium text-[#c5cef5]">{money(row.sgst)}</td>
                      <td className="px-4 py-3 text-sm font-bold text-white">{money(rowTotal)}</td>
                      <td className="px-4 py-3">
                        {row.status === 'Verified' ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                            <Check size={14} />
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void markInvoiceFixed(row.saleId)}
                            disabled={busy || loading}
                            className="rounded-md border border-rose-500/30 bg-rose-500/15 px-2 py-1 text-xs font-semibold text-rose-300 disabled:opacity-45"
                          >
                            Fix
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {paginated.length === 0 ? (
                  <tr className="border-t border-white/10">
                    <td colSpan={7} className="px-4 py-6 text-center text-sm font-medium text-[#9eabdb]">
                      No GST invoices found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3">
            <p className="text-xs text-[#8f9ccf]">
              Showing {filteredRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredRows.length)} of {filteredRows.length} results
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                className="h-8 rounded-md border border-white/10 px-3 text-xs font-semibold text-[#9eabdb] disabled:opacity-40"
                disabled={currentPage === 1}
              >
                Previous
              </button>
              {Array.from({ length: pageCount }, (_, idx) => idx + 1).slice(0, 4).map((page) => (
                <button
                  key={`p-${page}`}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`h-8 w-8 rounded-md text-xs font-semibold ${currentPage === page ? 'bg-[#2242ff] text-white' : 'border border-white/10 text-[#9eabdb]'}`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(pageCount, prev + 1))}
                className="h-8 rounded-md border border-white/10 px-3 text-xs font-semibold text-[#9eabdb] disabled:opacity-40"
                disabled={currentPage === pageCount}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3f4fe5] bg-[#1a28aa]/75 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2f47ff] text-white">
              <CircleCheck size={14} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#98a8f1]">Grand Total (Current View)</p>
              <p className="text-[11px] text-[#8798dc]">Based on {filteredRows.length} records</p>
            </div>
          </div>

          <div className="flex items-center gap-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8ea0ea]">Taxable</p>
              <p className="text-3xl leading-none font-black text-white">{money(totals.taxable)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8ea0ea]">Tax (CGST+SGST)</p>
              <p className="text-3xl leading-none font-black text-white">{money(totals.tax)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8ea0ea]">Net Payable</p>
              <p className="text-3xl leading-none font-black text-white">{money(totals.taxable + totals.tax)}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void payNow()}
            disabled={busy || loading || errorCount > 0 || filing.paid}
            className="h-10 rounded-lg bg-white px-6 text-sm font-semibold text-[#1630df] shadow-[0_8px_18px_rgba(0,0,0,0.25)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {filing.paid ? 'Paid' : 'Pay Now'}
          </button>
        </footer>

        {message ? (
          <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300">{message}</div>
        ) : null}
        {filing.paid ? (
          <div className="mt-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-200">
            GST already paid for {month}. Ref: {filing.paymentRef ?? 'N/A'} {filing.paidAt ? `at ${new Date(filing.paidAt).toLocaleString()}` : ''}
          </div>
        ) : null}
      </section>
    </main>
  );
}
