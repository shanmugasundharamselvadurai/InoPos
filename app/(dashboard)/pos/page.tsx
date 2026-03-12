 'use client';

import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingCart, X } from 'lucide-react';
import { useRouter } from 'next/navigation';

import Modal from '@/components/ui/Modal';
import { createSale, type PaymentItem } from '@/lib/actions/pos';
import { createClient } from '@/lib/supabase/client';

type Product = {
  id: string;
  name: string;
  sku?: string | null;
  price: number;
  category: string | null;
  tax_rate: number | null;
  stock: number | null;
};

type Customer = {
  id: string;
  name: string | null;
  credit_balance: number | null;
  loyalty_tier: string | null;
};

type Shift = {
  id: string;
  branch_id: string | null;
  cashier_id: string | null;
  status: 'open' | 'closed';
};

type CartLine = {
  id: string;
  product: Product;
  quantity: number;
};

type PaymentMode = 'CASH' | 'CARD' | 'UPI' | 'CREDIT';

const paymentModes: PaymentMode[] = ['CASH', 'CARD', 'UPI', 'CREDIT'];

const HELD_ORDERS_KEY_PREFIX = 'inotech-pos-held-orders:';

function money(value: number) {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

let localCartIdCounter = 0;

function makeId() {
  localCartIdCounter += 1;
  return `line-${Date.now()}-${localCartIdCounter}`;
}

function isWeighted(productName: string) {
  return productName.toLowerCase().includes('(kg)');
}

function quantityStep(productName: string) {
  return isWeighted(productName) ? 0.5 : 1;
}

function inferCategoryFromName(name: string): string {
  const value = name.toLowerCase();
  if (value.includes('milk') || value.includes('yogurt') || value.includes('cheese')) return 'Dairy & Eggs';
  if (value.includes('apple') || value.includes('lemon') || value.includes('avocado') || value.includes('(kg)')) return 'Vegetables';
  if (value.includes('coffee') || value.includes('tea') || value.includes('juice')) return 'Beverages';
  if (value.includes('bread') || value.includes('pasta') || value.includes('rice')) return 'Grocery';
  if (value.includes('chips') || value.includes('snack')) return 'Snacks';
  return 'General';
}

function productTone(name: string) {
  const tones = [
    'from-[#d7eef0] to-[#a6d2d7]',
    'from-[#f6e2cf] to-[#d7b48f]',
    'from-[#d4e9c8] to-[#9fca8e]',
    'from-[#f3edd1] to-[#d4bf79]',
    'from-[#dae4f1] to-[#b6c4e3]',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  return tones[hash % tones.length];
}

function loyaltyDiscountPct(tier: string | null) {
  if (!tier) return 0;
  if (tier.toLowerCase() === 'gold') return 10;
  if (tier.toLowerCase() === 'silver') return 5;
  if (tier.toLowerCase() === 'platinum') return 12;
  return 0;
}

function loadHeldOrdersFromStorage(userId: string | null): CartLine[][] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HELD_ORDERS_KEY_PREFIX + userId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as CartLine[][];
  } catch {
    return [];
  }
}

function saveHeldOrdersToStorage(userId: string | null, orders: CartLine[][]) {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HELD_ORDERS_KEY_PREFIX + userId, JSON.stringify(orders));
  } catch {
    // ignore
  }
}

export default function POSPage() {
  const router = useRouter();
  const supabase = useMemo(() => {
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);

  const [loading, setLoading] = useState(true);
  const [catalogMessage, setCatalogMessage] = useState('');
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All Items');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [heldOrders, setHeldOrders] = useState<CartLine[][]>([]);

  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CARD');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [splitAmounts, setSplitAmounts] = useState<Record<PaymentMode, string>>({
    CASH: '',
    CARD: '',
    UPI: '',
    CREDIT: '',
  });
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastSaleAmount, setLastSaleAmount] = useState(0);
  const [receiptNo, setReceiptNo] = useState('');
  const [lastPaymentLabel, setLastPaymentLabel] = useState('CARD');
  const [lastSaleTimestamp, setLastSaleTimestamp] = useState('');
  const [receiptMessage, setReceiptMessage] = useState('');

  const [clockLabel, setClockLabel] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [showHeldModal, setShowHeldModal] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!supabase) {
        if (!cancelled) {
          setLoading(false);
          setCatalogMessage('Supabase env missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then restart dev server.');
        }
        return;
      }

      setLoading(true);
      setPaymentError(null);
      setCatalogMessage('');

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (!cancelled) setLoading(false);
        return;
      }

      const uid = String(user.id ?? '');
      if (!cancelled) {
        setUserId(uid || null);
      }

      const [productPrimaryRes, customerRes, shiftRes] = await Promise.all([
        supabase.from('products').select('id,name,sku,price,tax_rate,stock,category').order('name'),
        supabase.from('customers').select('id,name,credit_balance,loyalty_points').order('name'),
        supabase.from('shifts').select('id,branch_id,cashier_id,status').eq('cashier_id', user.id).eq('status', 'open').maybeSingle(),
      ]);

      if (cancelled) return;

      let productRows = (productPrimaryRes.data ?? []) as Array<Record<string, unknown>>;
      let productError = productPrimaryRes.error;
      if (productPrimaryRes.error && String(productPrimaryRes.error.code ?? '') === '42703') {
        const fallbackProductRes = await supabase.from('products').select('id,name,sku,price,tax_rate,stock').order('name');
        productRows = (fallbackProductRes.data ?? []) as Array<Record<string, unknown>>;
        productError = fallbackProductRes.error;
      }

      const dbProducts = productRows.map((row) => ({
        id: String(row.id ?? ''),
        name: String(row.name ?? 'Product'),
        sku: row.sku ? String(row.sku) : null,
        price: Number(row.price ?? 0),
        category: String(row.category ?? inferCategoryFromName(String(row.name ?? 'Product'))),
        tax_rate: Number(row.tax_rate ?? 9),
        stock: Number(row.stock ?? 0),
      })) satisfies Product[];

      if (productError) {
        setProducts([]);
        setCatalogMessage('Failed to load products from Inventory. Check Supabase config and reload.');
      } else if (dbProducts.length === 0) {
        setProducts([]);
        setCatalogMessage('No products found. Add products from Inventory to start billing.');
      } else {
        setProducts(dbProducts);
        setCatalogMessage('');
      }
      setCustomers(
        ((customerRes.data ?? []) as Array<Record<string, unknown>>).map((customer) => {
          const points = Number(customer.loyalty_points ?? 0);
          const tier = points >= 2000 ? 'Platinum' : points >= 800 ? 'Gold' : points >= 1 ? 'Silver' : null;
          return {
            id: String(customer.id ?? ''),
            name: String(customer.name ?? 'Customer'),
            credit_balance: Number(customer.credit_balance ?? 0),
            loyalty_tier: tier,
          } satisfies Customer;
        })
      );
      setActiveShift((shiftRes.data ?? null) as Shift | null);
      if (!cancelled && uid) {
        setHeldOrders(loadHeldOrdersFromStorage(uid));
      }
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  useEffect(() => {
    function syncClock() {
      const now = new Date();
      setClockLabel(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setDateLabel(now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }));
    }

    syncClock();
    const interval = setInterval(syncClock, 15000);
    return () => clearInterval(interval);
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) set.add(p.category ?? 'Other');
    return ['All Items', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const inCategory = category === 'All Items' || (p.category ?? 'Other') === category;
      const inQuery =
        q.length === 0 ||
        p.name.toLowerCase().includes(q) ||
        (p.sku ? p.sku.toLowerCase().includes(q) : false);
      return inCategory && inQuery;
    });
  }, [category, products, query]);

  const selectedCustomer = useMemo(
    () => (selectedCustomerId ? customers.find((c) => c.id === selectedCustomerId) ?? null : null),
    [customers, selectedCustomerId]
  );

  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0), [cart]);
  const loyaltyDiscount = useMemo(() => {
    const pct = loyaltyDiscountPct(selectedCustomer?.loyalty_tier ?? null);
    return (subtotal * pct) / 100;
  }, [selectedCustomer?.loyalty_tier, subtotal]);
  const taxableAmount = Math.max(0, subtotal - loyaltyDiscount);
  const cgst = useMemo(() => taxableAmount * 0.09, [taxableAmount]);
  const sgst = useMemo(() => taxableAmount * 0.09, [taxableAmount]);
  const grandTotal = useMemo(() => Math.round((taxableAmount + cgst + sgst) * 100) / 100, [taxableAmount, cgst, sgst]);

  const splitTotal = useMemo(() => {
    return paymentModes.reduce((sum, mode) => sum + Number(splitAmounts[mode] || 0), 0);
  }, [splitAmounts]);

  const splitRemaining = useMemo(() => Math.round((grandTotal - splitTotal) * 100) / 100, [grandTotal, splitTotal]);

  function addToCart(product: Product) {
    const step = quantityStep(product.name);
    setCart((prev) => {
      const existing = prev.find((line) => line.product.id === product.id);
      if (existing) {
        return prev.map((line) => (line.product.id === product.id ? { ...line, quantity: Number((line.quantity + step).toFixed(2)) } : line));
      }
      return [...prev, { id: makeId(), product, quantity: step }];
    });
  }

  function updateQty(lineId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.id !== lineId) return line;
          const step = quantityStep(line.product.name);
          const nextQty = Number((line.quantity + delta * step).toFixed(2));
          return { ...line, quantity: Math.max(step, nextQty) };
        })
        .filter(Boolean)
    );
  }

  function removeLine(lineId: string) {
    setCart((prev) => prev.filter((line) => line.id !== lineId));
  }

  function clearOrder() {
    setCart([]);
  }

  function resumeHeldOrder(index: number) {
    if (index < 0 || index >= heldOrders.length) return;
    const order = heldOrders[index];
    if (!order || order.length === 0) return;
    setCart(order);
    const next = heldOrders.filter((_, i) => i !== index);
    setHeldOrders(next);
    saveHeldOrdersToStorage(userId, next);
    setShowHeldModal(false);
  }

  function discardHeldOrder(index: number) {
    const next = heldOrders.filter((_, i) => i !== index);
    setHeldOrders(next);
    saveHeldOrdersToStorage(userId, next);
  }

  function resetPaymentModal() {
    setSplitMode(false);
    setPaymentMode('CARD');
    setSplitAmounts({ CASH: '', CARD: '', UPI: '', CREDIT: '' });
    setPaymentError(null);
  }

  function printReceipt() {
    const timestamp = lastSaleTimestamp || `${clockLabel} • ${dateLabel}`;
    const receiptHtml = `
      <!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>Receipt ${receiptNo}</title>
          <style>
            * { box-sizing: border-box; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
            body { margin: 0; background: #f4f6fb; padding: 20px; color: #0f172a; }
            .card { background: #fff; border: 1px solid #dbe3f1; border-radius: 18px; padding: 18px; max-width: 360px; margin: 0 auto; }
            .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.4px; }
            .meta { margin-top: 4px; font-size: 12px; color: #64748b; }
            .sep { margin: 14px 0; border-top: 1px dashed #c9d4e6; }
            .row { display: flex; justify-content: space-between; margin: 10px 0; font-size: 14px; }
            .total { font-size: 20px; font-weight: 800; color: #2341ff; }
            .ok { margin-top: 12px; border: 1px solid #86efac; color: #047857; background: #ecfdf5; border-radius: 10px; padding: 10px; font-size: 13px; font-weight: 600; }
            .foot { margin-top: 16px; text-align: center; font-size: 11px; color: #94a3b8; }
            @media print {
              body { background: #fff; padding: 0; }
              .card { border: 0; border-radius: 0; max-width: none; }
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="brand">INOTECH SmartPOS</div>
            <div class="meta">Receipt #${receiptNo}</div>
            <div class="meta">${timestamp}</div>
            <div class="sep"></div>
            <div class="row"><span>Status</span><strong>PAID</strong></div>
            <div class="row"><span>Payment Mode</span><strong>${lastPaymentLabel}</strong></div>
            <div class="row total"><span>Grand Total</span><span>$${money(lastSaleAmount)}</span></div>
            <div class="ok">Transaction completed successfully.</div>
            <div class="foot">Thank you for shopping with us.</div>
          </div>
          <script>
            // Some browsers block print() if it isn't triggered from the opened window.
            // Auto-print on load and close after print (best effort).
            window.addEventListener('load', function () {
              try {
                window.focus();
                window.print();
              } catch (e) {}
            });
            window.addEventListener('afterprint', function () {
              window.close();
            });
          </script>
        </body>
      </html>
    `;

    try {
      const popup = window.open('about:blank', '_blank', 'width=420,height=720');
      if (popup && !popup.closed) {
        popup.document.open();
        popup.document.write(receiptHtml);
        popup.document.close();
        setReceiptMessage('Receipt opened. If print dialog does not appear, press Ctrl/Cmd+P.');
        return;
      }
    } catch {
      // Fall through to iframe path.
    }

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameWindow = iframe.contentWindow;
    if (!frameWindow) {
      iframe.remove();
      setReceiptMessage('Print popup blocked. Enable popups and retry.');
      return;
    }

    const cleanup = () => {
      setTimeout(() => iframe.remove(), 600);
    };

    const tryPrint = () => {
      try {
        frameWindow.focus();
        frameWindow.print();
        setReceiptMessage('Print dialog opened.');
      } catch {
        setReceiptMessage('Unable to auto-print. Use browser print shortcut (Ctrl/Cmd+P).');
      } finally {
        cleanup();
      }
    };

    iframe.onload = () => {
      window.setTimeout(tryPrint, 120);
    };

    // Keep popup guidance visible when browser blocks both popup + iframe print.
    setReceiptMessage('Trying fallback print dialog...');
    frameWindow.document.open();
    frameWindow.document.write(receiptHtml);
    frameWindow.document.close();
  }

  async function finalizeSale() {
    if (!activeShift?.branch_id) {
      setPaymentError('No active shift found. Please open shift.');
      return;
    }
    if (cart.length === 0) {
      setPaymentError('Cart is empty.');
      return;
    }

    let payments: PaymentItem[] = [];
    let paidByLabel: string = paymentMode;
    if (!splitMode) {
      payments = [{ mode: paymentMode, amount: grandTotal }];
    } else {
      payments = paymentModes
        .map((mode) => ({ mode, amount: Number(splitAmounts[mode] || 0) }))
        .filter((entry) => entry.amount > 0);

      if (payments.length === 0) {
        setPaymentError('Enter split payment amount.');
        return;
      }
      const sum = payments.reduce((acc, item) => acc + item.amount, 0);
      if (Math.abs(sum - grandTotal) > 0.01) {
        setPaymentError(`Split amount mismatch. Remaining: $${money(grandTotal - sum)}`);
        return;
      }
      paidByLabel = 'SPLIT';
    }

    setProcessing(true);
    setPaymentError(null);

    const result = await createSale({
      branchId: activeShift.branch_id,
      customerId: selectedCustomerId || null,
      shiftId: activeShift.id,
      items: cart.map((line) => ({
        product_id: line.product.id,
        quantity: line.quantity,
        price: line.product.price,
      })),
      payments,
    });

    if (!result.success) {
      setPaymentError(result.error ?? 'Payment failed.');
      setProcessing(false);
      return;
    }

    const payload = (result.data ?? {}) as Record<string, unknown>;
    const nextReceipt = String(payload.receipt_number ?? `INV-${Date.now().toString().slice(-8)}`);
    const warningRows = Array.isArray(payload.warnings) ? payload.warnings.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0) : [];
    const soldAt = new Date();
    const saleTimestamp = `${soldAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${soldAt.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    setLastSaleAmount(grandTotal);
    setReceiptNo(nextReceipt);
    setLastPaymentLabel(paidByLabel);
    setLastSaleTimestamp(saleTimestamp);
    setReceiptMessage(warningRows.length > 0 ? warningRows.join(' ') : '');
    setShowPaymentModal(false);
    setShowReceiptModal(true);
    clearOrder();
    setSelectedCustomerId('');
    resetPaymentModal();
    setProcessing(false);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6fb]">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-semibold text-slate-700 shadow-sm">Loading POS terminal...</div>
      </div>
    );
  }

  if (!activeShift) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6fb] p-6">
        <div className="max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-3xl font-black tracking-tight text-slate-900">Terminal Locked</h1>
          <p className="mt-2 text-slate-600">You need one active shift before billing starts for this cashier.</p>
          <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700">Open shift from Shift Management, then return to POS.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb]">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex h-[74px] items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">P</span>
            <p className="text-4xl font-black tracking-tight text-slate-900">SmartPOS</p>
            <span className="text-sm font-semibold text-[#324bff]">v2.4</span>
          </div>

          <div className="flex items-center gap-4">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">Online</span>
            <div className="text-right">
              <p className="text-base font-semibold text-slate-900">Sarah Jenkins</p>
              <p className="text-xs text-slate-500">Cashier #{activeShift.cashier_id?.slice(0, 4) || '42'}</p>
            </div>
            <span className="h-10 w-10 rounded-full bg-[linear-gradient(145deg,#ffd1a7,#ff8a68)]" />
          </div>
        </div>
      </header>

      <div className="grid min-h-[calc(100vh-74px)] lg:grid-cols-[1.6fr_1fr]">
        <section className="border-r border-slate-200 p-4 lg:p-5">
          <div className="flex items-center gap-3 rounded-full border border-slate-200 bg-white px-5">
            <Search size={18} className="text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (filteredProducts.length === 0) return;
                addToCart(filteredProducts[0]);
                setQuery('');
              }
            }}
              placeholder="Scan barcode or search products..."
              className="h-12 w-full bg-transparent text-sm font-semibold text-slate-700 outline-none placeholder:text-slate-400"
            />
            <span className="text-slate-300">◻</span>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-11 whitespace-nowrap rounded-full border px-5 text-sm font-semibold transition ${
                    active ? 'border-[#2341ff] bg-[#2341ff] text-white shadow-[0_10px_20px_rgba(35,65,255,0.3)]' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {catalogMessage ? (
              <div className="col-span-full rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700">{catalogMessage}</div>
            ) : null}
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => addToCart(product)}
                className="rounded-3xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className={`relative aspect-square rounded-2xl bg-gradient-to-br ${productTone(product.name)}`}>
                  <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {(product.stock ?? 0) > 0 ? 'In Stock' : 'Out'}
                  </span>
                </div>
                <p className="mt-3 text-[15px] font-bold leading-5 text-slate-900">{product.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">{product.category ?? 'General'}</p>
                <div className="mt-2 flex items-center justify-between">
                  <p className="text-3xl font-black tracking-tight text-[#2f45ff]">${money(product.price)}</p>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#eef1ff] text-[#2f45ff]">
                    <Plus size={16} />
                  </span>
                </div>
              </button>
            ))}
            {filteredProducts.length === 0 && !catalogMessage ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-500">
                No matching products.
              </div>
            ) : null}
          </div>
        </section>

        <aside className="flex flex-col bg-white">
          <div className="border-b border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-4xl font-black tracking-tight text-slate-900">Current Order</h2>
              <button type="button" onClick={clearOrder} className="text-base font-semibold text-[#2f45ff]">
                Clear All
              </button>
            </div>

            <div className="mt-3 rounded-xl border border-slate-200 bg-[#f7f9fc] px-3 py-2">
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="h-9 w-full bg-transparent text-sm font-semibold text-slate-700 outline-none"
              >
                <option value="">Select or add customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name ?? 'Customer'}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2f45ff]" />
                <span>Customer: {selectedCustomer?.name ?? 'Walk-in'}</span>
                <span>•</span>
                <span className="font-semibold text-emerald-600">Balance: ${money(Number(selectedCustomer?.credit_balance ?? 0))}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (selectedCustomerId) {
                    router.push(`/customers?customerId=${encodeURIComponent(selectedCustomerId)}`);
                  } else {
                    router.push('/customers');
                  }
                }}
                className="text-xs font-semibold text-[#2f45ff]"
              >
                Edit
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {cart.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <ShoppingCart className="mx-auto text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-600">No items in current order</p>
              </div>
            ) : (
              cart.map((line) => (
                <div key={line.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${productTone(line.product.name)}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-bold text-slate-900">{line.product.name}</p>
                    <p className="text-sm text-slate-500">${money(line.product.price)} / unit</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateQty(line.id, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-slate-800">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(line.id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2f45ff] text-white shadow-[0_8px_14px_rgba(35,65,255,0.35)]"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <p className="w-14 text-right text-xl font-black tracking-tight text-slate-800">${money(line.product.price * line.quantity)}</p>
                  <button type="button" onClick={() => removeLine(line.id)} className="text-slate-400">
                    <X size={14} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-200 p-5">
            <div className="space-y-1 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal (items: {cart.reduce((sum, line) => sum + line.quantity, 0)})</span>
                <span>${money(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Discount ({selectedCustomer?.loyalty_tier ?? 'No Loyalty'})</span>
                <span className="text-emerald-600">-${money(loyaltyDiscount)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>CGST (9%)</span>
                <span>${money(cgst)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>SGST (9%)</span>
                <span>${money(sgst)}</span>
              </div>
            </div>

            <div className="mt-4 flex items-end justify-between border-t border-dashed border-slate-200 pt-3">
              <p className="text-4xl font-black tracking-tight text-slate-900">Grand Total</p>
              <p className="text-6xl font-black tracking-tight text-[#2f45ff]">${money(grandTotal)}</p>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (cart.length === 0) return;
                  setHeldOrders((prev) => {
                    const next = [...prev, cart];
                    saveHeldOrdersToStorage(userId, next);
                    return next;
                  });
                  clearOrder();
                }}
                className="h-14 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-slate-600"
              >
                Hold
              </button>
              {(['CASH', 'UPI', 'CARD'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPaymentMode(mode)}
                  className={`h-14 rounded-2xl border text-sm font-semibold transition ${
                    paymentMode === mode ? 'border-[#2f45ff] bg-[#2f45ff] text-white shadow-[0_8px_18px_rgba(35,65,255,0.35)]' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {mode === 'UPI' ? 'UPI' : mode === 'CASH' ? 'Cash' : 'Card'}
                </button>
              ))}
            </div>

            {heldOrders.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowHeldModal(true)}
                className="mt-2 text-xs font-semibold text-[#2f45ff]"
              >
                Held Orders ({heldOrders.length})
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                resetPaymentModal();
                setShowPaymentModal(true);
              }}
              disabled={cart.length === 0}
              className="mt-4 h-14 w-full rounded-2xl bg-[#2341ff] text-lg font-semibold text-white shadow-[0_14px_28px_rgba(35,65,255,0.35)] disabled:opacity-40"
            >
              Place Order -&gt;
            </button>
          </div>
        </aside>
      </div>

      <Modal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          resetPaymentModal();
        }}
        title="Split Payment"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
              <span>Order Total</span>
              <span>${money(grandTotal)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSplitMode((prev) => !prev)}
            className={`h-11 w-full rounded-xl border text-sm font-semibold ${splitMode ? 'border-[#2f45ff] bg-[#2f45ff] text-white' : 'border-slate-200 bg-white text-slate-700'}`}
          >
            {splitMode ? 'Split Payment Enabled' : 'Enable Split Payment'}
          </button>

          {!splitMode ? (
            <div className="grid grid-cols-2 gap-2">
              {paymentModes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPaymentMode(mode)}
                  className={`h-11 rounded-xl border text-sm font-semibold ${paymentMode === mode ? 'border-[#2f45ff] bg-[#2f45ff] text-white' : 'border-slate-200 bg-white text-slate-700'}`}
                >
                  {mode}
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {paymentModes.map((mode) => (
                <div key={mode} className="flex items-center gap-3">
                  <span className="w-20 text-xs font-semibold text-slate-500">{mode}</span>
                  <input
                    value={splitAmounts[mode]}
                    onChange={(e) => setSplitAmounts((prev) => ({ ...prev, [mode]: e.target.value }))}
                    placeholder="0.00"
                    className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
                  />
                </div>
              ))}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold">
                <div className="flex justify-between text-slate-600">
                  <span>Entered</span>
                  <span>${money(splitTotal)}</span>
                </div>
                <div className={`mt-1 flex justify-between ${Math.abs(splitRemaining) < 0.01 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  <span>Remaining</span>
                  <span>${money(splitRemaining)}</span>
                </div>
              </div>
            </div>
          )}

          {paymentError ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{paymentError}</div> : null}

          <button
            type="button"
            disabled={processing || (splitMode && Math.abs(splitRemaining) > 0.01)}
            onClick={finalizeSale}
            className="h-12 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white disabled:opacity-40"
          >
            {processing ? 'Processing...' : 'Confirm Payment'}
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={showHeldModal}
        onClose={() => setShowHeldModal(false)}
        title="Held Orders"
        maxWidth="max-w-lg"
      >
        <div className="space-y-3">
          {heldOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-500">
              No held orders.
            </div>
          ) : null}
          {heldOrders.map((order, index) => {
            const itemCount = order.reduce((sum, line) => sum + line.quantity, 0);
            const amount = order.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
            return (
              <div
                key={index}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800">Held #{index + 1}</p>
                  <p className="text-xs text-slate-500">
                    {itemCount} items • ${money(amount)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => resumeHeldOrder(index)}
                    className="h-9 rounded-lg bg-[#2341ff] px-3 text-xs font-semibold text-white"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => discardHeldOrder(index)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                  >
                    Discard
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Modal>

      <Modal isOpen={showReceiptModal} onClose={() => setShowReceiptModal(false)} title="Payment Success" maxWidth="max-w-lg">
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-700">Transaction completed successfully.</p>
            <p className="mt-1 text-xs text-emerald-700">Receipt #{receiptNo}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Amount</span>
              <span className="font-semibold text-slate-900">${money(lastSaleAmount)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-slate-500">Paid By</span>
              <span className="font-semibold text-slate-900">{lastPaymentLabel}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-slate-500">Time</span>
              <span className="font-semibold text-slate-900">
                {lastSaleTimestamp || `${clockLabel} • ${dateLabel}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="h-11 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700"
              onClick={printReceipt}
            >
              Print Receipt
            </button>
            <button
              type="button"
              className="h-11 rounded-xl bg-[#2341ff] text-sm font-semibold text-white"
              onClick={() => {
                setShowReceiptModal(false);
                setReceiptMessage('');
              }}
            >
              New Order
            </button>
          </div>
          {receiptMessage ? <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">{receiptMessage}</div> : null}
        </div>
      </Modal>
    </div>
  );
}
