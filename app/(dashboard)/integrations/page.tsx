'use client';

import { useEffect, useMemo, useState } from 'react';
import { BellRing, CheckCircle2, ExternalLink, Globe, MessageSquare, Plus, Search, ShoppingBag, Smartphone, WalletCards } from 'lucide-react';

import Modal from '@/components/ui/Modal';
import { getIntegrationSnapshot, saveIntegrationConfig, testIntegrationConnection, updateIntegrationConnection } from '@/lib/actions/integrations';

type IntegrationName = 'Razorpay' | 'WhatsApp' | 'SMS Gateway' | 'Shopify' | 'Tally';
type ConnectionStatus = 'Connected' | 'Disconnected';

type Integration = {
  id: string;
  name: IntegrationName;
  category: 'Payments' | 'Messaging' | 'Commerce' | 'Accounting';
  description: string;
  status: ConnectionStatus;
  lastSync: string;
  latencyMs: number;
  webhooksOk: number;
  webhooksFail: number;
  icon: 'wallet' | 'chat' | 'phone' | 'shop' | 'globe';
};

function statusTone(status: ConnectionStatus) {
  return status === 'Connected' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600';
}

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | Integration['category']>('All');
  const [selected, setSelected] = useState<Integration | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [config, setConfig] = useState({
    apiKey: '',
    webhookSecret: '',
    endpoint: '',
    autoRetry: true,
  });

  useEffect(() => {
    let cancelled = false;

    async function loadIntegrations() {
      setLoading(true);
      const result = await getIntegrationSnapshot();
      if (cancelled) return;

      if (result.success && result.data) {
        const payload = result.data as { integrations?: Array<Record<string, unknown>> };
        const serverIntegrations = (payload.integrations ?? []).map((row, index) => ({
          id: String(row.id ?? `i-${index + 1}`),
          name:
            String(row.name ?? 'Razorpay') === 'WhatsApp'
              ? 'WhatsApp'
              : String(row.name ?? 'Razorpay') === 'SMS Gateway'
                ? 'SMS Gateway'
                : String(row.name ?? 'Razorpay') === 'Shopify'
                  ? 'Shopify'
                  : String(row.name ?? 'Razorpay') === 'Tally'
                    ? 'Tally'
                    : 'Razorpay',
          category:
            String(row.category ?? 'Payments') === 'Messaging'
              ? 'Messaging'
              : String(row.category ?? 'Payments') === 'Commerce'
                ? 'Commerce'
                : String(row.category ?? 'Payments') === 'Accounting'
                  ? 'Accounting'
                  : 'Payments',
          description: String(row.description ?? ''),
          status: String(row.status ?? 'Disconnected') === 'Connected' ? 'Connected' : 'Disconnected',
          lastSync: String(row.lastSync ?? 'Never'),
          latencyMs: Number(row.latencyMs ?? 0),
          webhooksOk: Number(row.webhooksOk ?? 0),
          webhooksFail: Number(row.webhooksFail ?? 0),
          icon:
            String(row.icon ?? 'wallet') === 'chat'
              ? 'chat'
              : String(row.icon ?? 'wallet') === 'phone'
                ? 'phone'
                : String(row.icon ?? 'wallet') === 'shop'
                  ? 'shop'
                  : String(row.icon ?? 'wallet') === 'globe'
                    ? 'globe'
                    : 'wallet',
        })) satisfies Integration[];

        setIntegrations(serverIntegrations);
        setSelected((current) => {
          if (current && serverIntegrations.some((entry) => entry.id === current.id)) {
            return serverIntegrations.find((entry) => entry.id === current.id) ?? serverIntegrations[0] ?? null;
          }
          return serverIntegrations[0] ?? null;
        });
      } else {
        setMessage(result.error ?? 'Failed to load integration snapshot from backend.');
      }

      setLoading(false);
    }

    void loadIntegrations();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return integrations.filter((item) => {
      const textMatch = q.length === 0 || item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      const categoryMatch = categoryFilter === 'All' || item.category === categoryFilter;
      return textMatch && categoryMatch;
    });
  }, [integrations, query, categoryFilter]);

  const connectedCount = integrations.filter((item) => item.status === 'Connected').length;
  const webhookFailures = integrations.reduce((sum, item) => sum + item.webhooksFail, 0);
  const avgLatency = Math.round(
    integrations.filter((item) => item.latencyMs > 0).reduce((sum, item) => sum + item.latencyMs, 0) /
      Math.max(1, integrations.filter((item) => item.latencyMs > 0).length)
  );

  function integrationIcon(icon: Integration['icon']) {
    if (icon === 'wallet') return <WalletCards size={18} />;
    if (icon === 'chat') return <MessageSquare size={18} />;
    if (icon === 'phone') return <Smartphone size={18} />;
    if (icon === 'shop') return <ShoppingBag size={18} />;
    return <Globe size={18} />;
  }

  async function toggleConnection(id: string) {
    const current = integrations.find((item) => item.id === id);
    if (!current) return;
    const nextEnabled = current.status !== 'Connected';
    setSaving(true);
    const result = await updateIntegrationConnection(current.name, nextEnabled);
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to update integration status.');
      setTimeout(() => setMessage(''), 2200);
      return;
    }
    setIntegrations((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: item.status === 'Connected' ? 'Disconnected' : 'Connected',
              lastSync: 'Just now',
              latencyMs: item.status === 'Connected' ? 0 : 540,
            }
          : item
      )
    );
    setMessage('Integration status updated.');
    setTimeout(() => setMessage(''), 1400);
  }

  function openConfig(integration: Integration) {
    setSelected(integration);
    setConfig({
      apiKey: '',
      webhookSecret: '',
      endpoint: `https://api.${integration.name.toLowerCase().replace(' ', '')}.com/webhooks/inotech`,
      autoRetry: true,
    });
    setShowConfigModal(true);
  }

  async function saveConfig() {
    if (!selected) return;
    setSaving(true);
    const result = await saveIntegrationConfig({
      name: selected.name,
      apiKey: config.apiKey,
      webhookSecret: config.webhookSecret,
      endpoint: config.endpoint,
      autoRetry: config.autoRetry,
    });
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Failed to save integration configuration.');
      setTimeout(() => setMessage(''), 2200);
      return;
    }
    setShowConfigModal(false);
    setMessage(`${selected.name} configuration saved.`);
    setTimeout(() => setMessage(''), 1800);
  }

  async function runConnectionTest() {
    if (!selected) return;
    setSaving(true);
    const result = await testIntegrationConnection(selected.name);
    setSaving(false);
    if (!result.success) {
      setMessage(result.error ?? 'Connection test failed.');
      setTimeout(() => setMessage(''), 2200);
      return;
    }
    const responseMs = Number((result.data as { responseMs?: number } | undefined)?.responseMs ?? 0);
    setMessage(`Test completed: ${responseMs} ms`);
    setTimeout(() => setMessage(''), 1800);
  }

  return (
    <div className="space-y-5">
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading integrations...</div> : null}

      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Integrations Marketplace</h1>
            <p className="mt-2 text-sm text-slate-500">Connect payment, messaging, commerce, and accounting providers with health monitoring.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              window.location.href = 'mailto:support@inotech.ai?subject=New%20integration%20request';
            }}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgba(47,69,255,0.28)]"
          >
            <Plus size={15} /> Request Integration
          </button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Connected</p>
          <p className="mt-2 text-5xl leading-none font-black text-slate-900">{connectedCount}</p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Webhook Failures</p>
          <p className="mt-2 text-5xl leading-none font-black text-amber-700">{webhookFailures}</p>
        </article>
        <article className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">Avg Latency</p>
          <p className="mt-2 text-5xl leading-none font-black text-blue-700">{avgLatency} ms</p>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.55fr_0.95fr]">
        <article className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[30px] leading-none font-black tracking-tight text-slate-900">Available Connectors</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3">
                <Search size={15} className="text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search integrations..."
                  className="w-[180px] bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | Integration['category'])}
                className="h-10 rounded-xl border border-slate-200 bg-[#f7f9fd] px-3 text-sm font-medium text-slate-600 outline-none"
              >
                <option>All</option>
                <option>Payments</option>
                <option>Messaging</option>
                <option>Commerce</option>
                <option>Accounting</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 p-4 md:grid-cols-2">
            {filtered.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-6 text-center text-sm font-semibold text-slate-500 md:col-span-2">No integrations available.</div> : null}
            {filtered.map((integration) => (
              <div key={integration.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#edf1ff] text-[#2f45ff]">{integrationIcon(integration.icon)}</div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(integration.status)}`}>{integration.status}</span>
                </div>
                <p className="mt-3 text-lg font-bold tracking-tight text-slate-900">{integration.name}</p>
                <p className="mt-1 text-xs text-slate-500">{integration.category}</p>
                <p className="mt-2 text-sm text-slate-600">{integration.description}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <p>Last sync: {integration.lastSync}</p>
                  <p>{integration.latencyMs ? `${integration.latencyMs} ms` : '--'}</p>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleConnection(integration.id)}
                    disabled={saving}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-50"
                  >
                    {integration.status === 'Connected' ? 'Disconnect' : 'Connect'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openConfig(integration)}
                    disabled={saving}
                    className="h-9 rounded-lg bg-[#2f45ff] px-3 text-xs font-semibold text-white"
                  >
                    Configure
                  </button>
                </div>
              </div>
            ))}
          </div>
        </article>

        <aside className="space-y-4">
          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Webhook Health</h3>
            <div className="mt-3 space-y-2.5">
              {integrations.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-800">{item.name}</p>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusTone(item.status)}`}>{item.status}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                    <p className="inline-flex items-center gap-1">
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      {item.webhooksOk} ok
                    </p>
                    <p className="inline-flex items-center gap-1">
                      <BellRing size={12} className="text-amber-600" />
                      {item.webhooksFail} fail
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
            <h3 className="text-xl leading-none font-black tracking-tight text-slate-900">Operational Notes</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="inline-flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 text-emerald-600" /> Enable retries for transient webhook failures.
              </li>
              <li className="inline-flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 text-emerald-600" /> Use unique secrets per branch for messaging providers.
              </li>
              <li className="inline-flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 text-emerald-600" /> Validate callback signatures server-side before processing.
              </li>
            </ul>
          </article>
        </aside>
      </section>

      {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{message}</div> : null}

      <Modal isOpen={showConfigModal} onClose={() => setShowConfigModal(false)} title={`${selected?.name ?? 'Integration'} Configuration`} maxWidth="max-w-lg">
        <div className="grid gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">API Key</span>
            <input
              value={config.apiKey}
              onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Webhook Secret</span>
            <input
              value={config.webhookSecret}
              onChange={(e) => setConfig((prev) => ({ ...prev, webhookSecret: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Endpoint URL</span>
            <input
              value={config.endpoint}
              onChange={(e) => setConfig((prev) => ({ ...prev, endpoint: e.target.value }))}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
            />
          </label>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-sm font-medium text-slate-700">Auto retry failed webhooks</p>
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, autoRetry: !prev.autoRetry }))}
              className={`h-7 w-12 rounded-full border p-1 transition ${config.autoRetry ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'}`}
            >
              <span className={`block h-5 w-5 rounded-full bg-white transition ${config.autoRetry ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => void saveConfig()}
            disabled={saving}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#2f45ff] text-sm font-semibold text-white disabled:opacity-50"
          >
            Save Configuration
          </button>
          <button type="button" onClick={() => void runConnectionTest()} disabled={saving} className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 disabled:opacity-50">
            Test <ExternalLink size={14} className="ml-1" />
          </button>
        </div>
      </Modal>
    </div>
  );
}
