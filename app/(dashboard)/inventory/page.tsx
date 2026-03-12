'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, ArrowLeftRight, PackagePlus, Search, Trash2 } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { getAnalyticsSnapshot } from '@/lib/actions/analytics';
import { getInventoryMovements, recordInventoryTransfer, recordInventoryWastage } from '@/lib/actions/inventory';
import { addProduct, deleteProduct, getProducts, updateProduct } from '@/lib/actions/product';

type InventoryItem = {
  id: string;
  name: string;
  brand: string;
  sku: string;
  barcode: string;
  category: string;
  supplier: string;
  cost: number;
  price: number;
  stock: number;
  reorder: number;
  expiryDays: number;
};

type TransferLog = {
  id: string;
  itemName: string;
  qty: number;
  from: string;
  to: string;
  when: string;
};

type WastageLog = {
  id: string;
  itemName: string;
  qty: number;
  reason: string;
  when: string;
};

function money(value: number) {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function marginPct(cost: number, price: number) {
  if (cost <= 0) return 0;
  return Math.round(((price - cost) / cost) * 100);
}

function inferCategoryFromName(name: string): string {
  const value = name.toLowerCase();
  if (value.includes('mouse') || value.includes('keyboard') || value.includes('charger')) return 'Electronics';
  if (value.includes('cable') || value.includes('adapter') || value.includes('case')) return 'Accessories';
  if (value.includes('coffee') || value.includes('tea') || value.includes('snack') || value.includes('beans')) return 'Groceries';
  if (value.includes('notebook') || value.includes('pen') || value.includes('paper')) return 'Stationery';
  return 'General';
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

export default function InventoryPage() {
  const bulkImportRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All Categories');
  const [supplier, setSupplier] = useState('All Suppliers');
  const [status, setStatus] = useState<'all' | 'instock' | 'low'>('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [showProductModal, setShowProductModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showWastageModal, setShowWastageModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);

  const [form, setForm] = useState({
    name: '',
    brand: '',
    sku: '',
    barcode: '',
    category: 'Groceries',
    supplier: 'FarmSource',
    cost: '0',
    price: '0',
    stock: '0',
    reorder: '10',
    expiryDays: '999',
  });

  const [transfer, setTransfer] = useState({ qty: '1', from: 'Main Branch', to: 'Downtown' });
  const [wastage, setWastage] = useState({ qty: '1', reason: 'Damage' });

  const [transferLogs, setTransferLogs] = useState<TransferLog[]>([]);
  const [wastageLogs, setWastageLogs] = useState<WastageLog[]>([]);
  const [recentSalesAmount, setRecentSalesAmount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadInventory() {
      setLoading(true);
      const result = await getProducts();
      if (cancelled) return;

      if (result.success && Array.isArray(result.data)) {
        const mapped = (result.data as Array<Record<string, unknown>>).map((row) => {
          const id = String(row.id ?? String(Date.now()));
          return {
            id,
            name: String(row.name ?? 'Product'),
            brand: 'Inotech',
            sku: String(row.sku ?? `SKU-${id.slice(0, 5)}`),
            barcode: id.slice(0, 8).toUpperCase(),
            category: String(row.category ?? inferCategoryFromName(String(row.name ?? 'Product'))),
            supplier: 'Default Supplier',
            cost: Number(row.cost_price ?? 0),
            price: Number(row.price ?? 0),
            stock: Number(row.stock ?? 0),
            reorder: 10,
            expiryDays: 999,
          } satisfies InventoryItem;
        });
        setItems(mapped);
        if (mapped.length === 0) {
          setMessage('No products found. Add products from Inventory to start tracking stock.');
        }
      } else if (!result.success) {
        setMessage(result.error ?? 'Failed to load inventory.');
      }

      setLoading(false);
    }

    void loadInventory();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadMovementLedger() {
      const result = await getInventoryMovements(80);
      if (cancelled) return;

      if (!result.success) {
        setMessage(result.error ?? 'Failed to load inventory ledger.');
        return;
      }

      const payload = result.data as { backendReady?: boolean; movements?: Array<Record<string, unknown>> } | undefined;
      const movements = payload?.movements ?? [];
      const transferRows = movements
        .filter((row) => String(row.movement_type ?? '') === 'TRANSFER_OUT' || String(row.movement_type ?? '') === 'TRANSFER_IN')
        .map((row, index) => ({
          id: String(row.id ?? `t-${index + 1}`),
          itemName: items.find((item) => item.id === String(row.product_id ?? ''))?.name ?? 'Product',
          qty: Math.abs(Number(row.quantity ?? 0)),
          from: String(row.source_branch ?? 'Main Branch'),
          to: String(row.destination_branch ?? 'Branch'),
          when: new Date(String(row.created_at ?? new Date().toISOString())).toLocaleString(),
        })) satisfies TransferLog[];

      const wastageRows = movements
        .filter((row) => String(row.movement_type ?? '') === 'DAMAGE')
        .map((row, index) => ({
          id: String(row.id ?? `w-${index + 1}`),
          itemName: items.find((item) => item.id === String(row.product_id ?? ''))?.name ?? 'Product',
          qty: Math.abs(Number(row.quantity ?? 0)),
          reason: String(row.reason ?? 'Damage'),
          when: new Date(String(row.created_at ?? new Date().toISOString())).toLocaleString(),
        })) satisfies WastageLog[];

      setTransferLogs(transferRows);
      setWastageLogs(wastageRows);
      if (payload && payload.backendReady === false) {
        setMessage('Inventory movement tables are not deployed yet. Running fallback mode.');
      }
    }

    void loadMovementLedger();
    return () => {
      cancelled = true;
    };
  }, [items]);

  useEffect(() => {
    let cancelled = false;

    async function loadSalesMetric() {
      const result = await getAnalyticsSnapshot('Week', 'All Branches');
      if (cancelled) return;
      if (!result.success || !result.data) return;
      const payload = result.data as { summary?: { revenue?: number } };
      setRecentSalesAmount(Number(payload.summary?.revenue ?? 0));
    }

    void loadSalesMetric();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => ['All Categories', ...Array.from(new Set(items.map((item) => item.category)))], [items]);
  const suppliers = useMemo(() => ['All Suppliers', ...Array.from(new Set(items.map((item) => item.supplier)))], [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const byQuery = q.length === 0 || item.name.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q) || item.barcode.includes(q);
      const byCategory = category === 'All Categories' || item.category === category;
      const bySupplier = supplier === 'All Suppliers' || item.supplier === supplier;
      const byStatus = status === 'all' ? true : status === 'low' ? item.stock < item.reorder : item.stock >= item.reorder;
      return byQuery && byCategory && bySupplier && byStatus;
    });
  }, [category, items, query, status, supplier]);

  const lowStockItems = useMemo(() => items.filter((item) => item.stock < item.reorder), [items]);
  const batchExpiryItems = useMemo(() => items.filter((item) => item.expiryDays <= 30), [items]);

  const pageSize = 5;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const totalStockValue = useMemo(() => items.reduce((sum, item) => sum + item.stock * item.cost, 0), [items]);
  const expiringSoon = batchExpiryItems.length;
  const selectedItem = useMemo(() => (selectedId ? items.find((item) => item.id === selectedId) ?? null : null), [items, selectedId]);

  function openCreateModal() {
    setSelectedId(null);
    setForm({
      name: '',
      brand: '',
      sku: '',
      barcode: '',
      category: 'Groceries',
      supplier: 'FarmSource',
      cost: '0',
      price: '0',
      stock: '0',
      reorder: '10',
      expiryDays: '999',
    });
    setShowProductModal(true);
  }

  function openEditModal(item: InventoryItem) {
    setSelectedId(item.id);
    setForm({
      name: item.name,
      brand: item.brand,
      sku: item.sku,
      barcode: item.barcode,
      category: item.category,
      supplier: item.supplier,
      cost: String(item.cost),
      price: String(item.price),
      stock: String(item.stock),
      reorder: String(item.reorder),
      expiryDays: String(item.expiryDays),
    });
    setShowProductModal(true);
  }

  async function saveProduct() {
    const payload: InventoryItem = {
      id: selectedId ?? String(Date.now()),
      name: form.name,
      brand: form.brand,
      sku: form.sku,
      barcode: form.barcode,
      category: form.category,
      supplier: form.supplier,
      cost: Number(form.cost || 0),
      price: Number(form.price || 0),
      stock: Number(form.stock || 0),
      reorder: Number(form.reorder || 0),
      expiryDays: Number(form.expiryDays || 999),
    };

    setSaving(true);
    if (selectedId) {
      const result = await updateProduct(selectedId, {
        name: payload.name,
        sku: payload.sku || undefined,
        category: payload.category,
        price: payload.price,
        cost_price: payload.cost,
        stock: payload.stock,
      });
      if (!result.success && result.error) {
        setMessage(result.error);
      } else {
        setMessage('Product updated.');
      }
    } else {
      const result = await addProduct({
        name: payload.name,
        sku: payload.sku || undefined,
        category: payload.category,
        price: payload.price,
        cost_price: payload.cost,
        stock: payload.stock,
      });
      if (result.success && result.data) {
        payload.id = String((result.data as Record<string, unknown>).id ?? payload.id);
        setMessage('Product created.');
      } else if (result.error) {
        setMessage(result.error);
      }
    }
    setSaving(false);

    setItems((prev) => {
      if (selectedId) return prev.map((item) => (item.id === selectedId ? payload : item));
      return [payload, ...prev];
    });

    setShowProductModal(false);
  }

  async function submitTransfer() {
    if (!selectedItem) return;
    const qty = Number(transfer.qty || 0);
    if (qty <= 0) return;

    setSaving(true);
    const result = await recordInventoryTransfer({
      productId: selectedItem.id,
      qty,
      from: transfer.from,
      to: transfer.to,
    });
    setSaving(false);

    if (!result.success) {
      setMessage(result.error ?? 'Failed to submit transfer.');
      return;
    }

    const nextStock = Number((result.data as { afterStock?: number } | undefined)?.afterStock ?? Math.max(0, selectedItem.stock - qty));

    setTransferLogs((prev) => [
      {
        id: String(Date.now()),
        itemName: selectedItem.name,
        qty,
        from: transfer.from,
        to: transfer.to,
        when: new Date().toLocaleString(),
      },
      ...prev,
    ]);

    setItems((prev) => prev.map((item) => (item.id === selectedItem.id ? { ...item, stock: nextStock } : item)));
    setMessage('Stock transfer recorded.');
    setShowTransferModal(false);
  }

  async function submitWastage() {
    if (!selectedItem) return;
    const qty = Number(wastage.qty || 0);
    if (qty <= 0) return;

    setSaving(true);
    const result = await recordInventoryWastage({
      productId: selectedItem.id,
      qty,
      reason: wastage.reason,
    });
    setSaving(false);

    if (!result.success) {
      setMessage(result.error ?? 'Failed to submit wastage.');
      return;
    }

    const nextStock = Number((result.data as { afterStock?: number } | undefined)?.afterStock ?? Math.max(0, selectedItem.stock - qty));

    setWastageLogs((prev) => [
      {
        id: String(Date.now()),
        itemName: selectedItem.name,
        qty,
        reason: wastage.reason,
        when: new Date().toLocaleString(),
      },
      ...prev,
    ]);

    setItems((prev) => prev.map((item) => (item.id === selectedItem.id ? { ...item, stock: nextStock } : item)));
    setMessage('Wastage entry recorded.');
    setShowWastageModal(false);
  }

  async function removeProduct(itemId: string) {
    setSaving(true);
    const result = await deleteProduct(itemId);
    setSaving(false);
    if (!result.success && result.error) {
      setMessage(result.error);
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== itemId));
    setMessage('Product removed.');
  }

  async function handleBulkImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setSaving(true);
      const csv = await file.text();
      const rawRows = parseCsvRows(csv);
      if (rawRows.length === 0) {
        setMessage('Bulk import CSV is empty.');
        return;
      }

      const header = rawRows[0].map((value) => value.toLowerCase());
      const hasHeader = ['name', 'product', 'sku', 'barcode', 'price', 'stock', 'cost'].some((token) => header.includes(token));
      const rows = hasHeader ? rawRows.slice(1) : rawRows;

      const findIndex = (aliases: string[]): number => {
        if (!hasHeader) return -1;
        return header.findIndex((token) => aliases.includes(token));
      };

      const idxName = findIndex(['name', 'product', 'item']);
      const idxSku = findIndex(['sku', 'barcode', 'code']);
      const idxCategory = findIndex(['category']);
      const idxCost = findIndex(['cost', 'costprice', 'cost_price']);
      const idxPrice = findIndex(['price', 'saleprice', 'sale_price', 'mrp']);
      const idxStock = findIndex(['stock', 'qty', 'quantity']);
      const idxTax = findIndex(['tax', 'tax%', 'tax_rate']);
      const idxBrand = findIndex(['brand']);
      const idxSupplier = findIndex(['supplier', 'vendor']);
      const idxReorder = findIndex(['reorder', 'reorder_level']);
      const idxExpiry = findIndex(['expiry_days', 'expirydays', 'expiry']);

      const importedItems: InventoryItem[] = [];
      const failedRows: string[] = [];

      for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        const row = rows[rowIndex];
        const name = (idxName >= 0 ? row[idxName] : row[0])?.trim() || '';
        if (!name) continue;

        const sku = (idxSku >= 0 ? row[idxSku] : row[1])?.trim() || `SKU-${Date.now()}-${rowIndex}`;
        const categoryValue = (idxCategory >= 0 ? row[idxCategory] : '')?.trim() || inferCategoryFromName(name);
        const cost = Math.max(0, asNumber(idxCost >= 0 ? row[idxCost] : row[2], 0));
        const price = Math.max(0, asNumber(idxPrice >= 0 ? row[idxPrice] : row[3], 0));
        const stock = Math.max(0, asNumber(idxStock >= 0 ? row[idxStock] : row[4], 0));
        const tax = Math.max(0, asNumber(idxTax >= 0 ? row[idxTax] : row[5], 0));
        const brand = (idxBrand >= 0 ? row[idxBrand] : '')?.trim() || 'Inotech';
        const supplierName = (idxSupplier >= 0 ? row[idxSupplier] : '')?.trim() || 'Default Supplier';
        const reorder = Math.max(1, asNumber(idxReorder >= 0 ? row[idxReorder] : undefined, 10));
        const expiryDays = Math.max(0, asNumber(idxExpiry >= 0 ? row[idxExpiry] : undefined, 999));

        const created = await addProduct({
          name,
          sku,
          category: categoryValue,
          price,
          cost_price: cost,
          stock,
          tax_rate: tax,
        });

        if (!created.success) {
          failedRows.push(`Row ${rowIndex + 1}`);
          continue;
        }

        const createdId = String((created.data as Record<string, unknown> | undefined)?.id ?? `${Date.now()}-${rowIndex}`);
        importedItems.push({
          id: createdId,
          name,
          brand,
          sku,
          barcode: sku,
          category: categoryValue,
          supplier: supplierName,
          cost,
          price,
          stock,
          reorder,
          expiryDays,
        });
      }

      if (importedItems.length > 0) {
        setItems((prev) => [...importedItems, ...prev]);
      }

      if (importedItems.length === 0 && failedRows.length === 0) {
        setMessage('No valid rows found in bulk CSV.');
      } else if (failedRows.length > 0) {
        setMessage(`Bulk import done. Added ${importedItems.length} product(s). Failed: ${failedRows.slice(0, 4).join(', ')}.`);
      } else {
        setMessage(`Bulk import completed. Added ${importedItems.length} product(s).`);
      }
    } catch {
      setMessage('Bulk import failed. Please check CSV format.');
    } finally {
      setSaving(false);
      event.target.value = '';
    }
  }

  return (
    <div className="space-y-4">
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Loading inventory...</div> : null}
      {message ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">{message}</div> : null}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-[24px] border border-[#dce3f5] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#eef1ff] text-[#2f45ff]">$</span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">+12.5%</span>
          </div>
          <p className="mt-4 text-5xl font-black tracking-tight text-[#2d3f8f]">${money(totalStockValue)}</p>
          <p className="text-base font-semibold text-[#4862d3]">Total Stock Value</p>
        </article>

        <article className="rounded-[24px] border border-[#f1dce1] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-500">
              <AlertTriangle size={18} />
            </span>
            <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-600">Action Needed</span>
          </div>
          <p className="mt-4 text-5xl font-black tracking-tight text-[#2d3f8f]">{lowStockItems.length}</p>
          <p className="text-base font-semibold text-[#4862d3]">Low Stock Items</p>
        </article>

        <article className="rounded-[24px] border border-[#e3e6f2] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-500">
              <PackagePlus size={18} />
            </span>
            <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-600">Next 30 Days</span>
          </div>
          <p className="mt-4 text-5xl font-black tracking-tight text-[#2d3f8f]">{expiringSoon}</p>
          <p className="text-base font-semibold text-[#4862d3]">Items Expiring Soon</p>
        </article>

        <article className="rounded-[24px] border border-[#dce3f5] bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#eef1ff] text-[#2f45ff]">$</span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">+4.2%</span>
          </div>
          <p className="mt-4 text-5xl font-black tracking-tight text-[#2d3f8f]">${money(recentSalesAmount)}</p>
          <p className="text-base font-semibold text-[#4862d3]">Recent Sales (7d)</p>
        </article>
      </section>

      <section className="overflow-hidden rounded-[24px] border border-[#dce3f5] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
        <div className="border-b border-[#e5ebf8] p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-11 min-w-[220px] flex-1 items-center gap-2 rounded-full border border-slate-200 bg-[#f5f7fd] px-4">
              <Search size={16} className="text-slate-400" />
              <input
                value={query}
                onChange={(e) => {
                  setPage(1);
                  setQuery(e.target.value);
                }}
                placeholder="Search by name, SKU, barcode"
                className="w-full bg-transparent text-sm font-medium text-slate-700 outline-none placeholder:text-slate-400"
              />
            </div>

            <select
              value={category}
              onChange={(e) => {
                setPage(1);
                setCategory(e.target.value);
              }}
              className="h-11 rounded-full border border-slate-200 bg-[#f5f7fd] px-4 text-sm font-semibold text-slate-600"
            >
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select
              value={supplier}
              onChange={(e) => {
                setPage(1);
                setSupplier(e.target.value);
              }}
              className="h-11 rounded-full border border-slate-200 bg-[#f5f7fd] px-4 text-sm font-semibold text-slate-600"
            >
              {suppliers.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value as 'all' | 'instock' | 'low');
              }}
              className="h-11 rounded-full border border-slate-200 bg-[#f5f7fd] px-4 text-sm font-semibold text-slate-600"
            >
              <option value="all">Status: All</option>
              <option value="instock">In Stock</option>
              <option value="low">Low Stock</option>
            </select>

            <button
              type="button"
              onClick={() => bulkImportRef.current?.click()}
              className="h-11 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-[#4a5dcc]"
            >
              Bulk Import
            </button>
            <input ref={bulkImportRef} type="file" accept=".csv,text/csv" onChange={handleBulkImport} className="hidden" />
            <button
              type="button"
              onClick={openCreateModal}
              className="h-11 rounded-full bg-[#2341ff] px-5 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(35,65,255,0.3)]"
            >
              + Add Product
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStatus('low')}
              className="h-9 rounded-full border border-amber-200 bg-amber-50 px-4 text-xs font-semibold text-amber-700"
            >
              Low Stock View ({lowStockItems.length})
            </button>
            <button
              type="button"
              onClick={() => setShowBatchModal(true)}
              className="h-9 rounded-full border border-indigo-200 bg-indigo-50 px-4 text-xs font-semibold text-indigo-700"
            >
              Batch & Expiry ({batchExpiryItems.length})
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selectedItem) return;
                setShowTransferModal(true);
              }}
              className="h-9 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600"
            >
              Stock Transfer
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selectedItem) return;
                setShowWastageModal(true);
              }}
              className="h-9 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600"
            >
              Wastage / Damage
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="border-b border-[#e5ebf8] bg-[#f9fbff]">
              <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-[#5a6fcf]">
                <th className="px-4 py-3">Product Name</th>
                <th className="px-4 py-3">SKU / Barcode</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Price (Margin)</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-sm font-semibold text-[#6070aa]">
                    No inventory items found.
                  </td>
                </tr>
              ) : null}
              {rows.map((row) => {
                const low = row.stock < row.reorder;
                const margin = marginPct(row.cost, row.price);
                const selected = selectedId === row.id;

                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedId(row.id)}
                    className={`cursor-pointer border-b border-[#edf1fb] ${selected ? 'bg-[#f5f8ff]' : low ? 'bg-[#fffdf8]' : 'bg-white'}`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="h-10 w-10 rounded-xl bg-[linear-gradient(160deg,#dfe8ff,#c5d4fb)]" />
                        <div>
                          <p className="text-[18px] font-bold leading-5 text-[#1f2d5a]">{row.name}</p>
                          <p className="text-sm text-[#6070aa]">{row.brand}</p>
                          {row.expiryDays <= 7 ? <p className="text-xs font-semibold text-rose-500">Exp: {row.expiryDays} days</p> : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-[#5568b8]">{row.sku}</p>
                      <p className="text-sm text-[#6070aa]">{row.barcode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#edf2ff] px-3 py-1 text-xs font-semibold text-[#566ecf]">{row.category}</span>
                    </td>
                    <td className="px-4 py-3 text-base font-semibold text-[#3c4f96]">${money(row.cost)}</td>
                    <td className="px-4 py-3">
                      <p className="text-lg font-black text-[#2d3f8f]">${money(row.price)}</p>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">+{margin}%</span>
                    </td>
                    <td className="px-4 py-3">
                      <p className={`text-xl font-black ${low ? 'text-amber-600' : 'text-[#2d3f8f]'}`}>{row.stock}</p>
                      <p className={`text-xs font-semibold ${low ? 'text-amber-600' : 'text-emerald-600'}`}>{low ? 'Low Stock' : 'In Stock'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(row);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(row.id);
                            setShowTransferModal(true);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600"
                        >
                          Transfer
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void removeProduct(row.id);
                          }}
                          disabled={saving}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#e5ebf8] px-4 py-3">
          <p className="text-xs font-semibold text-[#6070aa]">
            {filtered.length === 0
              ? 'Showing 0 of 0 items'
              : `Showing ${(page - 1) * pageSize + 1}-${Math.min(page * pageSize, filtered.length)} of ${filtered.length} items`}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="h-9 w-9 rounded-full border border-slate-200 bg-white text-[#5a6fcf] disabled:opacity-40"
            >
              <ArrowLeftRight size={14} className="mx-auto rotate-90" />
            </button>
            {Array.from({ length: pageCount }).map((_, idx) => {
              const pageNo = idx + 1;
              const active = pageNo === page;
              return (
                <button
                  key={pageNo}
                  type="button"
                  onClick={() => setPage(pageNo)}
                  className={`h-9 w-9 rounded-full border text-sm font-semibold ${
                    active ? 'border-[#2341ff] bg-[#2341ff] text-white' : 'border-slate-200 bg-white text-[#6070aa]'
                  }`}
                >
                  {pageNo}
                </button>
              );
            })}
            <button
              type="button"
              disabled={page === pageCount}
              onClick={() => setPage((prev) => Math.min(pageCount, prev + 1))}
              className="h-9 w-9 rounded-full border border-slate-200 bg-white text-[#5a6fcf] disabled:opacity-40"
            >
              <ArrowLeftRight size={14} className="mx-auto -rotate-90" />
            </button>
          </div>
        </div>
      </section>

      <Modal isOpen={showProductModal} onClose={() => setShowProductModal(false)} title={selectedId ? 'Edit Product' : 'Add Product'} maxWidth="max-w-2xl">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['Product Name', 'name'],
            ['Brand', 'brand'],
            ['SKU', 'sku'],
            ['Barcode', 'barcode'],
            ['Category', 'category'],
            ['Supplier', 'supplier'],
            ['Cost', 'cost'],
            ['Price', 'price'],
            ['Stock', 'stock'],
            ['Reorder Level', 'reorder'],
            ['Expiry Days', 'expiryDays'],
          ].map(([label, field]) => (
            <label key={field} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</span>
              <input
                value={form[field as keyof typeof form]}
                onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            void saveProduct();
          }}
          disabled={saving}
          className="mt-4 h-11 w-full rounded-xl bg-[#2341ff] text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Product'}
        </button>
      </Modal>

      <Modal isOpen={showTransferModal} onClose={() => setShowTransferModal(false)} title="Stock Transfer" maxWidth="max-w-lg">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Product: {selectedItem?.name ?? '-'}</p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Quantity</span>
            <input
              value={transfer.qty}
              onChange={(e) => setTransfer((prev) => ({ ...prev, qty: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">From Branch</span>
              <input
                value={transfer.from}
                onChange={(e) => setTransfer((prev) => ({ ...prev, from: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 px-3"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">To Branch</span>
              <input
                value={transfer.to}
                onChange={(e) => setTransfer((prev) => ({ ...prev, to: e.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-200 px-3"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => {
              void submitTransfer();
            }}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#2341ff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Submit Transfer
          </button>
          {transferLogs.length > 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              Last: {transferLogs[0].qty} x {transferLogs[0].itemName} ({transferLogs[0].from} -&gt; {transferLogs[0].to})
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal isOpen={showWastageModal} onClose={() => setShowWastageModal(false)} title="Wastage / Damage Entry" maxWidth="max-w-lg">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Product: {selectedItem?.name ?? '-'}</p>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Quantity</span>
            <input
              value={wastage.qty}
              onChange={(e) => setWastage((prev) => ({ ...prev, qty: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Reason</span>
            <input
              value={wastage.reason}
              onChange={(e) => setWastage((prev) => ({ ...prev, reason: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              void submitWastage();
            }}
            disabled={saving}
            className="h-11 w-full rounded-xl bg-[#2341ff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Submit Wastage
          </button>
          {wastageLogs.length > 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              Last: {wastageLogs[0].qty} x {wastageLogs[0].itemName} ({wastageLogs[0].reason})
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal isOpen={showBatchModal} onClose={() => setShowBatchModal(false)} title="Batch & Expiry Monitor" maxWidth="max-w-xl">
        <div className="space-y-2">
          {batchExpiryItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">No near-expiry batches.</div>
          ) : (
            batchExpiryItems.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-sm font-semibold text-slate-800">{item.name}</p>
                <p className="text-xs text-slate-500">
                  SKU {item.sku} • Expires in {item.expiryDays} days • Stock {item.stock}
                </p>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
