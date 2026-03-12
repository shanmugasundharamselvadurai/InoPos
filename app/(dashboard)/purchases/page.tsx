'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Bell, Search, Trash2 } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { createSupplier, getSuppliersSnapshot } from '@/lib/actions/suppliers';
import { commitPurchaseEntry, getPurchaseWorkspace, savePurchaseDraft } from '@/lib/actions/purchases';

type PurchaseLine = {
  id: string;
  productId?: string | null;
  product: string;
  barcode: string;
  batch: string;
  expiry: string;
  qty: number;
  cost: number;
  tax: number;
  salePrice: number;
};

type CatalogItem = {
  id?: string;
  name: string;
  barcode: string;
  defaultCost: number;
  defaultTax: number;
  defaultSale: number;
  branchId?: string | null;
};

type LocalPurchaseDraft = {
  id: string;
  savedAt: string;
  branchId: string;
  supplierQuery: string;
  billNo: string;
  purchaseDate: string;
  paymentMode: 'Credit' | 'Cash' | 'Partial';
  remarks: string;
  lines: PurchaseLine[];
};

const LOCAL_PURCHASE_DRAFTS_KEY = 'inotech_purchase_drafts_v1';

function money(value: number) {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function genBatch(index: number) {
  return `${String.fromCharCode(65 + (index % 26))}-${String(200 + index)}`;
}

function buildLocalLineId(index: number) {
  return `l-${Date.now()}-${index}`;
}

function buildGeneratedBarcode(index: number) {
  const base = `${Date.now()}${index}`.replace(/\D/g, '');
  return base.padEnd(12, '0').slice(0, 12);
}

function readLocalDrafts(): LocalPurchaseDraft[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_PURCHASE_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as LocalPurchaseDraft[];
  } catch {
    return [];
  }
}

function saveLocalDraft(draft: Omit<LocalPurchaseDraft, 'id' | 'savedAt'>): string {
  const now = new Date().toISOString();
  const nextDraft: LocalPurchaseDraft = {
    id: `draft-${Date.now()}`,
    savedAt: now,
    ...draft,
  };
  const previous = readLocalDrafts();
  const updated = [nextDraft, ...previous].slice(0, 25);
  window.localStorage.setItem(LOCAL_PURCHASE_DRAFTS_KEY, JSON.stringify(updated));
  return now;
}

function getLatestLocalDraft(): LocalPurchaseDraft | null {
  const drafts = readLocalDrafts();
  return drafts[0] ?? null;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      const next = line[i + 1];
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  result.push(current.trim());
  return result;
}

function parseCsvRows(csvText: string): string[][] {
  return csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => parseCsvLine(line));
}

function asNumber(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function PurchasesPage() {
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [branchOptions, setBranchOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [supplierOptions, setSupplierOptions] = useState<string[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string>('');
  const [lines, setLines] = useState<PurchaseLine[]>([]);

  const [supplierQuery, setSupplierQuery] = useState('');
  const [billNo, setBillNo] = useState('INV-2023-894');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [scanQuery, setScanQuery] = useState('');
  const [remarks, setRemarks] = useState('');
  const [paymentMode, setPaymentMode] = useState<'Credit' | 'Cash' | 'Partial'>('Credit');

  const [showNewProductModal, setShowNewProductModal] = useState(false);
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [supplierSaving, setSupplierSaving] = useState(false);

  const [newProduct, setNewProduct] = useState({
    name: '',
    barcode: '',
    cost: '0',
    tax: '18',
    sale: '0',
  });

  const [newSupplier, setNewSupplier] = useState({
    name: '',
    code: '',
  });

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      setLoading(true);
      const [workspaceResult, suppliersResult] = await Promise.all([getPurchaseWorkspace(), getSuppliersSnapshot()]);
      if (cancelled) return;

      if (workspaceResult.success && workspaceResult.data) {
        const payload = workspaceResult.data as { products?: Array<Record<string, unknown>>; branches?: Array<Record<string, unknown>> };
        const products = (payload.products ?? []).map((row) => ({
          id: String(row.id ?? ''),
          name: String(row.name ?? 'Product'),
          barcode: String(row.sku ?? ''),
          defaultCost: Number(row.cost_price ?? row.price ?? 0),
          defaultTax: Number(row.tax_rate ?? 0),
          defaultSale: Number(row.price ?? 0),
          branchId: row.branch_id ? String(row.branch_id) : null,
        })) satisfies CatalogItem[];

        const branches = (payload.branches ?? []).map((row) => ({
          id: String(row.id ?? ''),
          name: String(row.name ?? 'Branch'),
        }));

        setCatalog(products);
        setBranchOptions(branches);
        setActiveBranchId((current) => current || branches[0]?.id || '');
        if (products.length === 0) {
          setSaveMessage('No products in catalog yet. Add via Inventory or New Product in this screen.');
        }
      } else {
        setSaveMessage(workspaceResult.error ?? 'Backend workspace unavailable. Running in local mode.');
      }

      if (suppliersResult.success && suppliersResult.data) {
        const payload = suppliersResult.data as { suppliers?: Array<Record<string, unknown>> };
        const names = (payload.suppliers ?? [])
          .map((row) => String(row.name ?? '').trim())
          .filter((name) => name.length > 0);
        setSupplierOptions(Array.from(new Set(names)));
      }

      setLoading(false);
    }

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const draft = getLatestLocalDraft();
    if (!draft) return;
    if (Array.isArray(draft.lines) && draft.lines.length > 0) {
      setLines(draft.lines);
    }
    setSupplierQuery(draft.supplierQuery ?? '');
    setBillNo(draft.billNo ?? '');
    setPurchaseDate(draft.purchaseDate ?? '');
    setPaymentMode(draft.paymentMode ?? 'Credit');
    setRemarks(draft.remarks ?? '');
    if (draft.branchId) setActiveBranchId(draft.branchId);
    const savedAtLabel = new Date(draft.savedAt).toLocaleString();
    setSaveMessage(`Loaded last local draft (${savedAtLabel}).`);
  }, []);

  const subtotal = useMemo(() => lines.reduce((sum, line) => sum + line.cost * line.qty, 0), [lines]);
  const taxTotal = useMemo(() => lines.reduce((sum, line) => sum + line.cost * line.qty * (line.tax / 100), 0), [lines]);
  const grandTotal = useMemo(() => subtotal + taxTotal, [subtotal, taxTotal]);

  const stockSkuCount = useMemo(() => lines.length * 624, [lines.length]);

  function addLineFromCatalog(item: CatalogItem) {
    setLines((prev) => [
      ...prev,
      {
        id: buildLocalLineId(prev.length + 1),
        productId: item.id ?? null,
        product: item.name,
        barcode: item.barcode,
        batch: genBatch(prev.length + 1),
        expiry: '12/26',
        qty: 1,
        cost: item.defaultCost,
        tax: item.defaultTax,
        salePrice: item.defaultSale,
      },
    ]);
  }

  function onScanAdd() {
    const q = scanQuery.trim().toLowerCase();
    if (!q) return;
    const match = catalog.find((item) => item.name.toLowerCase().includes(q) || item.barcode.includes(q));
    if (match) addLineFromCatalog(match);
    setScanQuery('');
  }

  function updateLine(id: string, patch: Partial<PurchaseLine>) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function removeLine(id: string) {
    setLines((prev) => prev.filter((line) => line.id !== id));
  }

  async function handleCsvImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const csv = await file.text();
      const rawRows = parseCsvRows(csv);
      if (rawRows.length === 0) {
        setSaveMessage('CSV file is empty.');
        return;
      }

      const headerTokens = rawRows[0].map((cell) => cell.trim().toLowerCase());
      const hasHeader = ['name', 'product', 'barcode', 'qty', 'quantity', 'cost', 'saleprice', 'sale_price'].some((token) => headerTokens.includes(token));
      const rows = hasHeader ? rawRows.slice(1) : rawRows;

      const findIndex = (aliases: string[]): number => {
        if (!hasHeader) return -1;
        return headerTokens.findIndex((token) => aliases.includes(token));
      };

      const idxName = findIndex(['name', 'product', 'item']);
      const idxBarcode = findIndex(['barcode', 'sku', 'code']);
      const idxQty = findIndex(['qty', 'quantity']);
      const idxCost = findIndex(['cost', 'costprice', 'cost_price']);
      const idxTax = findIndex(['tax', 'tax%', 'tax_rate']);
      const idxSale = findIndex(['saleprice', 'sale_price', 'price', 'mrp']);
      const idxBatch = findIndex(['batch']);
      const idxExpiry = findIndex(['expiry', 'exp']);

      const importedLines = rows.reduce<PurchaseLine[]>((acc, cells, index) => {
          const name = (idxName >= 0 ? cells[idxName] : cells[0])?.trim() || '';
          const barcode = (idxBarcode >= 0 ? cells[idxBarcode] : cells[1])?.trim() || '';
          const match = catalog.find((item) => item.barcode === barcode || item.name.toLowerCase() === name.toLowerCase());

          if (!name && !barcode) return acc;

          acc.push({
            id: `csv-${Date.now()}-${index}`,
            productId: match?.id ?? null,
            product: name || match?.name || `CSV Item ${index + 1}`,
            barcode: barcode || match?.barcode || '',
            batch: (idxBatch >= 0 ? cells[idxBatch] : '')?.trim() || genBatch(index + 1),
            expiry: (idxExpiry >= 0 ? cells[idxExpiry] : '')?.trim() || '12/26',
            qty: Math.max(1, asNumber(idxQty >= 0 ? cells[idxQty] : cells[2], 1)),
            cost: Math.max(0, asNumber(idxCost >= 0 ? cells[idxCost] : cells[3], match?.defaultCost ?? 0)),
            tax: Math.max(0, asNumber(idxTax >= 0 ? cells[idxTax] : cells[4], match?.defaultTax ?? 0)),
            salePrice: Math.max(0, asNumber(idxSale >= 0 ? cells[idxSale] : cells[5], match?.defaultSale ?? 0)),
          });
          return acc;
        }, []);

      if (importedLines.length === 0) {
        setSaveMessage('No valid rows found in CSV.');
        return;
      }

      setLines((prev) => [...prev, ...importedLines]);
      setSaveMessage(`CSV imported successfully. Added ${importedLines.length} line(s).`);
    } catch {
      setSaveMessage('Failed to read CSV file. Please verify format and try again.');
    } finally {
      event.target.value = '';
    }
  }

  function addNewProduct() {
    if (!newProduct.name.trim()) return;
    const nextIndex = catalog.length + 1;
    const product: CatalogItem = {
      name: newProduct.name.trim(),
      barcode: newProduct.barcode.trim() || buildGeneratedBarcode(nextIndex),
      defaultCost: Number(newProduct.cost || 0),
      defaultTax: Number(newProduct.tax || 0),
      defaultSale: Number(newProduct.sale || 0),
    };
    setCatalog((prev) => [product, ...prev]);
    addLineFromCatalog(product);
    setShowNewProductModal(false);
    setNewProduct({ name: '', barcode: '', cost: '0', tax: '18', sale: '0' });
  }

  async function saveSupplier() {
    if (!newSupplier.name.trim()) return;

    setSupplierSaving(true);
    const result = await createSupplier({
      name: newSupplier.name.trim(),
      contact: newSupplier.code.trim() || undefined,
    });
    setSupplierSaving(false);

    if (!result.success) {
      setSaveMessage(result.error ?? 'Failed to save supplier.');
      return;
    }

    setSupplierOptions((prev) => Array.from(new Set([newSupplier.name.trim(), ...prev])));
    setSupplierQuery(newSupplier.name.trim());
    setNewSupplier({ name: '', code: '' });
    setShowAddSupplierModal(false);
    setSaveMessage('Supplier saved successfully.');
  }

  async function saveDraft() {
    if (lines.length === 0) {
      setSaveMessage('Cannot save empty draft.');
      return;
    }

    const savedAt = saveLocalDraft({
      branchId: activeBranchId,
      supplierQuery,
      billNo,
      purchaseDate,
      paymentMode,
      remarks,
      lines,
    });

    const result = await savePurchaseDraft({
      branchId: activeBranchId || undefined,
      supplierName: supplierQuery.trim() || undefined,
      billNo,
      purchaseDate,
      paymentMode,
      remarks,
      lines: lines.map((line) => ({
        productId: line.productId ?? undefined,
        name: line.product,
        barcode: line.barcode,
        qty: line.qty,
        cost: line.cost,
        tax: line.tax,
        salePrice: line.salePrice,
      })),
    });

    if (result.success && result.data) {
      const payload = result.data as { draftId?: string; savedAt?: string };
      const at = new Date(payload.savedAt ?? savedAt).toLocaleString();
      setSaveMessage(`Draft saved (DB + local) at ${at}. Ref: ${payload.draftId ?? 'N/A'}`);
      return;
    }

    const localLabel = new Date(savedAt).toLocaleString();
    setSaveMessage(`${result.error ?? 'Draft DB save failed.'} Local draft saved at ${localLabel}.`);
  }

  async function updateStock() {
    if (lines.length === 0) return;
    setSaving(true);
    const result = await commitPurchaseEntry({
      branchId: activeBranchId || undefined,
      supplierName: supplierQuery.trim() || undefined,
      billNo,
      purchaseDate,
      paymentMode,
      remarks,
      lines: lines.map((line) => ({
        productId: line.productId ?? undefined,
        name: line.product,
        barcode: line.barcode,
        qty: line.qty,
        cost: line.cost,
        tax: line.tax,
        salePrice: line.salePrice,
      })),
    });
    setSaving(false);

    if (!result.success) {
      setSaveMessage(result.error ?? 'Failed to update stock.');
      return;
    }

    const payload = (result.data ?? {}) as Record<string, unknown>;
    const createdProducts = Number(payload.createdProducts ?? 0);
    const updatedProducts = Number(payload.updatedProducts ?? 0);
    const movementEntries = Number(payload.movementEntries ?? 0);
    const warnings = Array.isArray(payload.warnings) ? (payload.warnings as string[]) : [];
    setSaveMessage(
      `Stock updated: ${updatedProducts} updated, ${createdProducts} created, ${movementEntries} ledger entries. Total inward value ₹${money(
        Number(payload.grandTotal ?? grandTotal)
      )}${warnings.length > 0 ? `. Warning: ${warnings[0]}` : '.'}`
    );
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#0b1028_0%,#0a0f24_100%)] p-4 text-[#d7def8]">
      <header className="mb-3 rounded-2xl border border-white/10 bg-[#131a3a] px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2638ff] text-sm font-bold text-white">P</div>
            <p className="text-3xl font-black tracking-tight text-white">Purchase Entry</p>
            <p className="text-sm text-[#8f9bd2]">Dashboard / Inventory / Inward Stock</p>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className="h-9 w-9 rounded-lg border border-white/10 bg-[#1a2144] text-[#8f9bd2]">
              <Bell size={15} className="mx-auto" />
            </button>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3250ff] text-xs font-bold text-white">JD</div>
          </div>
        </div>
      </header>
      {loading ? <div className="mb-3 rounded-xl border border-white/10 bg-[#151d40] px-3 py-2 text-sm font-semibold text-[#c7d2ff]">Loading purchase workspace...</div> : null}

      <section className="mb-3 grid gap-3 xl:grid-cols-[1.8fr_0.85fr]">
        <article className="rounded-2xl border border-white/10 bg-[#151d40] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-3xl font-black tracking-tight text-white">Supplier Details</h2>
            <button type="button" onClick={() => setShowAddSupplierModal(true)} className="text-sm font-semibold text-[#4f68ff]">
              + Add New Supplier
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-[1.3fr_0.7fr_0.7fr]">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8290cb]">Select Supplier</span>
              <div className="flex h-11 items-center gap-2 rounded-xl border border-[#2e3b71] bg-[#0f1531] px-3">
                <Search size={15} className="text-[#7080bd]" />
                <input
                  value={supplierQuery}
                  onChange={(e) => setSupplierQuery(e.target.value)}
                  list="purchase-supplier-options"
                  placeholder="Search supplier by name or code..."
                  className="w-full bg-transparent text-sm font-medium text-[#d4dbf9] outline-none placeholder:text-[#5c689f]"
                />
              </div>
              <datalist id="purchase-supplier-options">
                {supplierOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8290cb]">Bill No.</span>
              <input
                value={billNo}
                onChange={(e) => setBillNo(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#2e3b71] bg-[#0f1531] px-3 text-sm font-medium text-[#d4dbf9] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8290cb]">Purchase Date</span>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#2e3b71] bg-[#0f1531] px-3 text-sm font-medium text-[#d4dbf9] outline-none"
              />
            </label>
          </div>
          {branchOptions.length > 0 ? (
            <div className="mt-3">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8290cb]">Branch</span>
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#2e3b71] bg-[#0f1531] px-3 text-sm font-medium text-[#d4dbf9] outline-none"
              >
                {branchOptions.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </article>

        <article className="rounded-2xl border border-white/10 bg-[#151d40] p-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#3250ff]">Stock Status</h2>
          <p className="mt-1 text-xs text-[#8290cb]">Current active inventory</p>
          <p className="mt-4 text-6xl leading-none font-black tracking-tight text-white">{stockSkuCount.toLocaleString()}</p>
          <p className="mt-2 text-sm font-semibold text-emerald-400">+ Total SKUs</p>
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#151d40]">
        <div className="border-b border-white/10 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[300px] flex-1 items-center gap-2 rounded-xl border border-[#3551ff] bg-[#10183a] px-3">
              <Search size={15} className="text-[#7080bd]" />
              <input
                value={scanQuery}
                onChange={(e) => setScanQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onScanAdd();
                }}
                placeholder="Scan barcode or type product name to add..."
                className="h-11 w-full bg-transparent text-sm font-medium text-[#d4dbf9] outline-none placeholder:text-[#5c689f]"
              />
              <button type="button" onClick={onScanAdd} className="rounded-lg bg-[#23305d] px-2 py-1 text-xs font-semibold text-[#9fb0ef]">
                Enter
              </button>
            </div>

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="h-11 rounded-xl border border-white/10 bg-[#1a2348] px-4 text-sm font-semibold text-[#d2d9f9]"
            >
              Import CSV
            </button>
            <input ref={csvInputRef} type="file" accept=".csv,text/csv" onChange={handleCsvImport} className="hidden" />
            <button
              type="button"
              onClick={() => setShowNewProductModal(true)}
              className="h-11 rounded-xl border border-white/10 bg-[#1a2348] px-4 text-sm font-semibold text-[#d2d9f9]"
            >
              New Product
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-[#1b2448]">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-[#7e8ec8]">
                <th className="px-3 py-3">#</th>
                <th className="px-3 py-3">Product Details</th>
                <th className="px-3 py-3">Batch / Exp</th>
                <th className="px-3 py-3">Qty</th>
                <th className="px-3 py-3">Cost Price</th>
                <th className="px-3 py-3">Tax %</th>
                <th className="px-3 py-3">Landing</th>
                <th className="px-3 py-3">Sale Price</th>
                <th className="px-3 py-3">Margin</th>
                <th className="px-3 py-3">Total</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => {
                const landing = line.cost * (1 + line.tax / 100);
                const lineTotal = landing * line.qty;
                const margin = landing > 0 ? Math.round(((line.salePrice - landing) / landing) * 100) : 0;
                return (
                  <tr key={line.id} className="border-t border-white/10">
                    <td className="px-3 py-3 text-sm text-[#7f8fc5]">{idx + 1}</td>
                    <td className="px-3 py-3">
                      <p className="text-sm font-semibold text-white">{line.product}</p>
                      <p className="text-xs text-[#7f8fc5]">BC: {line.barcode}</p>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        value={line.batch}
                        onChange={(e) => updateLine(line.id, { batch: e.target.value })}
                        className="mb-1 h-8 w-[70px] rounded border border-[#2e3b71] bg-[#0f1531] px-2 text-xs text-[#d4dbf9]"
                      />
                      <input
                        value={line.expiry}
                        onChange={(e) => updateLine(line.id, { expiry: e.target.value })}
                        className="h-8 w-[70px] rounded border border-[#2e3b71] bg-[#0f1531] px-2 text-xs text-[#d4dbf9]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        value={line.qty}
                        onChange={(e) => updateLine(line.id, { qty: Math.max(1, Number(e.target.value || 1)) })}
                        className="h-8 w-[56px] rounded border border-[#2e3b71] bg-[#0f1531] px-2 text-sm font-semibold text-[#d4dbf9]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        value={line.cost}
                        onChange={(e) => updateLine(line.id, { cost: Number(e.target.value || 0) })}
                        className="h-8 w-[90px] rounded border border-[#2e3b71] bg-[#0f1531] px-2 text-sm font-semibold text-[#d4dbf9]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        value={line.tax}
                        onChange={(e) => updateLine(line.id, { tax: Number(e.target.value || 0) })}
                        className="h-8 w-[64px] rounded border border-[#2e3b71] bg-[#0f1531] px-2 text-sm font-semibold text-[#d4dbf9]"
                      />
                    </td>
                    <td className="px-3 py-3 text-sm font-semibold text-[#9fb0ef]">{money(landing)}</td>
                    <td className="px-3 py-3">
                      <input
                        value={line.salePrice}
                        onChange={(e) => updateLine(line.id, { salePrice: Number(e.target.value || 0) })}
                        className="h-8 w-[90px] rounded border border-[#2e3b71] bg-[#0f1531] px-2 text-sm font-semibold text-[#3551ff]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-md px-2 py-1 text-xs font-semibold ${margin >= 20 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                        {margin}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-sm font-bold text-white">{money(lineTotal)}</td>
                    <td className="px-3 py-3">
                      <button type="button" onClick={() => removeLine(line.id)} className="text-[#7f8fc5] hover:text-rose-400">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {lines.length === 0 ? (
                <tr className="border-t border-white/10">
                  <td colSpan={11} className="px-3 py-6 text-center text-sm font-semibold text-[#7f8fc5]">
                    No purchase lines added. Scan, import CSV, or add a product.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <footer className="grid gap-2 border-t border-white/10 p-3 lg:grid-cols-[1.2fr_1fr_1fr] lg:items-end">
          <div className="grid gap-2 sm:grid-cols-[0.7fr_1fr]">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8290cb]">Payment Mode</p>
              <div className="grid grid-cols-3 rounded-xl border border-white/10 bg-[#0f1531] p-1">
                {(['Credit', 'Cash', 'Partial'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`h-8 rounded-lg text-xs font-semibold ${paymentMode === mode ? 'bg-[#2638ff] text-white' : 'text-[#7f8fc5]'}`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8290cb]">Remarks / Notes</p>
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Add optional notes..."
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0f1531] px-3 text-sm text-[#d4dbf9] placeholder:text-[#5c689f] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-right">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8290cb]">Subtotal</p>
              <p className="text-3xl font-black tracking-tight text-white">{money(subtotal)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#8290cb]">Total GST</p>
              <p className="text-3xl font-black tracking-tight text-white">{money(taxTotal)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#3250ff]">Grand Total</p>
              <p className="text-5xl leading-none font-black tracking-tight text-white">{money(grandTotal)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => void saveDraft()}
              className="h-14 rounded-xl border border-white/20 bg-[#121a3b] px-5 text-sm font-semibold text-[#d4dbf9]"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => void updateStock()}
              disabled={saving}
              className="h-14 rounded-xl bg-[#2638ff] px-6 text-lg font-semibold text-white shadow-[0_14px_30px_rgba(38,56,255,0.38)] disabled:opacity-50"
            >
              {saving ? 'Updating...' : 'Update Stock'}
            </button>
          </div>
        </footer>
      </section>

      {saveMessage ? (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300">{saveMessage}</div>
      ) : null}

      <Modal isOpen={showNewProductModal} onClose={() => setShowNewProductModal(false)} title="New Product" maxWidth="max-w-md">
        <div className="space-y-3">
          {[
            ['Name', 'name'],
            ['Barcode', 'barcode'],
            ['Cost Price', 'cost'],
            ['Tax %', 'tax'],
            ['Sale Price', 'sale'],
          ].map(([label, field]) => (
            <label key={field} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>
              <input
                value={newProduct[field as keyof typeof newProduct]}
                onChange={(e) => setNewProduct((prev) => ({ ...prev, [field]: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
              />
            </label>
          ))}
          <button type="button" onClick={addNewProduct} className="h-11 w-full rounded-xl bg-[#2638ff] text-sm font-semibold text-white">
            Add Product
          </button>
        </div>
      </Modal>

      <Modal isOpen={showAddSupplierModal} onClose={() => setShowAddSupplierModal(false)} title="Add Supplier" maxWidth="max-w-md">
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Supplier Name</span>
            <input
              value={newSupplier.name}
              onChange={(e) => setNewSupplier((prev) => ({ ...prev, name: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Supplier Code</span>
            <input
              value={newSupplier.code}
              onChange={(e) => setNewSupplier((prev) => ({ ...prev, code: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
            />
          </label>
          <button
            type="button"
            onClick={() => void saveSupplier()}
            disabled={supplierSaving}
            className="h-11 w-full rounded-xl bg-[#2638ff] text-sm font-semibold text-white disabled:opacity-60"
          >
            {supplierSaving ? 'Saving Supplier...' : 'Save Supplier'}
          </button>
        </div>
      </Modal>
    </main>
  );
}
