 'use client';

import { useEffect, useState } from 'react';
import { Building2, CreditCard, KeyRound, LaptopMinimal, Save, ShieldCheck, UserCog } from 'lucide-react';
import { getAdminPreferenceSettings, getAdminSettingsOverview, saveAdminPreferenceSettings, updateBusinessName } from '@/lib/actions/admin';
import { switchSubscriptionPlan } from '@/lib/actions/subscription';

type SettingsTab = 'business' | 'branch' | 'rbac' | 'devices' | 'audit' | 'subscription';

type Device = {
  id: string;
  name: string;
  branch: string;
  lastSeen: string;
  status: 'Online' | 'Offline';
};

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('business');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const [business, setBusiness] = useState({
    legalName: 'INOTECH SmartPOS Pvt Ltd',
    brandName: 'INOTECH',
    email: 'support@inotech.ai',
    phone: '+91 98765 00000',
    gstin: '33ABCDE1234F1Z4',
    address: 'Anna Salai, Chennai',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
  });

  const [branchSettings, setBranchSettings] = useState({
    defaultTax: 'GST 18%',
    openingHour: '09:00',
    closingHour: '22:00',
    allowNegativeStock: false,
    stockTransferApproval: true,
    shiftLockOnClose: true,
    creditLimit: '50000',
  });

  const [rbacDefaults, setRbacDefaults] = useState({
    cashierCanDiscount: true,
    cashierCanRefund: false,
    managerNeedsApprovalForExpense: true,
    pinRequiredForVoid: true,
    autoLogoutMins: '15',
  });

  const [auditPrefs, setAuditPrefs] = useState({
    retainDays: '365',
    alertOnHighRisk: true,
    alertEmail: 'security@inotech.ai',
    exportWeeklyDigest: true,
    includeIpAndDevice: true,
  });

  const [subscription, setSubscription] = useState({
    plan: 'Growth',
    billingCycle: 'Monthly',
    nextRenewal: '2026-03-01',
    autoRenew: true,
    seats: '25',
    branchLimit: '5',
  });

  const [currentPlanId, setCurrentPlanId] = useState<'starter' | 'growth' | 'pro'>('growth');

  const [devices, setDevices] = useState<Device[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadOverview() {
      setLoading(true);
      const [result, prefsResult] = await Promise.all([getAdminSettingsOverview(), getAdminPreferenceSettings()]);
      if (cancelled) return;

      if (result.success && result.data) {
        const data = result.data as Record<string, unknown>;
        const planRaw = String(data.plan ?? 'growth').toLowerCase();
        const normalizedPlan: 'starter' | 'growth' | 'pro' =
          planRaw === 'starter' || planRaw === 'pro' ? (planRaw as 'starter' | 'pro') : 'growth';
        setCurrentPlanId(normalizedPlan);
        setBusiness((prev) => ({ ...prev, legalName: String(data.tenantName ?? prev.legalName) }));
        setSubscription((prev) => ({
          ...prev,
          plan: normalizedPlan.charAt(0).toUpperCase() + normalizedPlan.slice(1),
          seats: String(data.staffCount ?? prev.seats),
          branchLimit: String(data.branchCount ?? prev.branchLimit),
        }));
      } else if (!result.success) {
        setMessage(result.error ?? 'Failed to load settings overview.');
      }

      if (prefsResult.success && prefsResult.data) {
        const prefs = prefsResult.data as Record<string, unknown>;
        const businessPatch = prefs.businessProfile as Record<string, unknown> | undefined;
        const branchPatch = prefs.branchSettings as Record<string, unknown> | undefined;
        const rbacPatch = prefs.rbacDefaults as Record<string, unknown> | undefined;
        const auditPatch = prefs.auditPrefs as Record<string, unknown> | undefined;
        const subscriptionPatch = prefs.subscriptionPrefs as Record<string, unknown> | undefined;
        const deviceRows = prefs.devices as Array<Record<string, unknown>> | undefined;

        if (businessPatch) {
          setBusiness((prev) => ({
            ...prev,
            legalName: String(businessPatch.legalName ?? prev.legalName),
            brandName: String(businessPatch.brandName ?? prev.brandName),
            email: String(businessPatch.email ?? prev.email),
            phone: String(businessPatch.phone ?? prev.phone),
            gstin: String(businessPatch.gstin ?? prev.gstin),
            address: String(businessPatch.address ?? prev.address),
            currency: String(businessPatch.currency ?? prev.currency),
            timezone: String(businessPatch.timezone ?? prev.timezone),
          }));
        }

        if (branchPatch) {
          setBranchSettings((prev) => ({
            ...prev,
            defaultTax: String(branchPatch.defaultTax ?? prev.defaultTax),
            openingHour: String(branchPatch.openingHour ?? prev.openingHour),
            closingHour: String(branchPatch.closingHour ?? prev.closingHour),
            allowNegativeStock: Boolean(branchPatch.allowNegativeStock ?? prev.allowNegativeStock),
            stockTransferApproval: Boolean(branchPatch.stockTransferApproval ?? prev.stockTransferApproval),
            shiftLockOnClose: Boolean(branchPatch.shiftLockOnClose ?? prev.shiftLockOnClose),
            creditLimit: String(branchPatch.creditLimit ?? prev.creditLimit),
          }));
        }

        if (rbacPatch) {
          setRbacDefaults((prev) => ({
            ...prev,
            cashierCanDiscount: Boolean(rbacPatch.cashierCanDiscount ?? prev.cashierCanDiscount),
            cashierCanRefund: Boolean(rbacPatch.cashierCanRefund ?? prev.cashierCanRefund),
            managerNeedsApprovalForExpense: Boolean(rbacPatch.managerNeedsApprovalForExpense ?? prev.managerNeedsApprovalForExpense),
            pinRequiredForVoid: Boolean(rbacPatch.pinRequiredForVoid ?? prev.pinRequiredForVoid),
            autoLogoutMins: String(rbacPatch.autoLogoutMins ?? prev.autoLogoutMins),
          }));
        }

        if (auditPatch) {
          setAuditPrefs((prev) => ({
            ...prev,
            retainDays: String(auditPatch.retainDays ?? prev.retainDays),
            alertOnHighRisk: Boolean(auditPatch.alertOnHighRisk ?? prev.alertOnHighRisk),
            alertEmail: String(auditPatch.alertEmail ?? prev.alertEmail),
            exportWeeklyDigest: Boolean(auditPatch.exportWeeklyDigest ?? prev.exportWeeklyDigest),
            includeIpAndDevice: Boolean(auditPatch.includeIpAndDevice ?? prev.includeIpAndDevice),
          }));
        }

        if (subscriptionPatch) {
          setSubscription((prev) => ({
            ...prev,
            billingCycle: String(subscriptionPatch.billingCycle ?? prev.billingCycle),
            nextRenewal: String(subscriptionPatch.nextRenewal ?? prev.nextRenewal),
            autoRenew: Boolean(subscriptionPatch.autoRenew ?? prev.autoRenew),
            seats: String(subscriptionPatch.seats ?? prev.seats),
            branchLimit: String(subscriptionPatch.branchLimit ?? prev.branchLimit),
          }));
        }

        if (Array.isArray(deviceRows)) {
          const mappedDevices = deviceRows.map((row) => ({
            id: String(row.id ?? ''),
            name: String(row.name ?? 'Unknown Device'),
            branch: String(row.branch ?? 'Unassigned'),
            lastSeen: String(row.lastSeen ?? 'Unknown'),
            status: String(row.status ?? 'Offline') === 'Online' ? ('Online' as const) : ('Offline' as const),
          }));
          setDevices(mappedDevices);
        }
      } else if (!prefsResult.success) {
        setMessage(prefsResult.error ?? 'Failed to load settings preferences.');
      }

      setLoading(false);
    }

    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveSettings(scope: string) {
    let saveResult: { success: boolean; error?: string } | null = null;

    if (scope === 'Business') {
      const result = await updateBusinessName(business.legalName);
      if (!result.success) {
        setMessage(result.error ?? 'Business settings save failed.');
        setTimeout(() => setMessage(''), 2200);
        return;
      }
      saveResult = await saveAdminPreferenceSettings({
        businessProfile: {
          legalName: business.legalName,
          brandName: business.brandName,
          email: business.email,
          phone: business.phone,
          gstin: business.gstin,
          address: business.address,
          currency: business.currency,
          timezone: business.timezone,
        } as Record<string, unknown>,
      });
    } else if (scope === 'Branch policy') {
      saveResult = await saveAdminPreferenceSettings({ branchSettings: branchSettings as Record<string, unknown> });
    } else if (scope === 'RBAC') {
      saveResult = await saveAdminPreferenceSettings({ rbacDefaults: rbacDefaults as Record<string, unknown> });
    } else if (scope === 'Device trust') {
      saveResult = await saveAdminPreferenceSettings({ devices: devices as Array<Record<string, unknown>> });
    } else if (scope === 'Audit') {
      saveResult = await saveAdminPreferenceSettings({ auditPrefs: auditPrefs as Record<string, unknown> });
    } else if (scope === 'Subscription') {
      const planLabel = subscription.plan.trim().toLowerCase();
      const nextPlanId: 'starter' | 'growth' | 'pro' =
        planLabel === 'starter' || planLabel === 'pro' ? (planLabel as 'starter' | 'pro') : 'growth';

      if (nextPlanId !== currentPlanId) {
        const switchResult = await switchSubscriptionPlan(nextPlanId);
        if (!switchResult.success) {
          setMessage(switchResult.error ?? 'Plan switch failed from settings.');
          setTimeout(() => setMessage(''), 2200);
          return;
        }
        setCurrentPlanId(nextPlanId);
      }

      saveResult = await saveAdminPreferenceSettings({ subscriptionPrefs: subscription as Record<string, unknown> });
    }

    if (saveResult && !saveResult.success) {
      setMessage(saveResult.error ?? `${scope} settings save failed.`);
      setTimeout(() => setMessage(''), 2200);
      return;
    }

    setMessage(`${scope} settings saved successfully.`);
    setTimeout(() => setMessage(''), 1800);
  }

  function revokeDevice(deviceId: string) {
    setDevices((prev) => prev.filter((device) => device.id !== deviceId));
  }

  function toggleDeviceStatus(deviceId: string) {
    setDevices((prev) =>
      prev.map((device) => {
        if (device.id !== deviceId) return device;
        return { ...device, status: device.status === 'Online' ? 'Offline' : 'Online', lastSeen: 'Just now' };
      })
    );
  }

  const tabs: { id: SettingsTab; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
    { id: 'business', label: 'Business', icon: Building2 },
    { id: 'branch', label: 'Branch', icon: Building2 },
    { id: 'rbac', label: 'RBAC', icon: UserCog },
    { id: 'devices', label: 'Devices', icon: LaptopMinimal },
    { id: 'audit', label: 'Audit', icon: ShieldCheck },
    { id: 'subscription', label: 'Subscription', icon: CreditCard },
  ];

  return (
    <div className="space-y-5">
      <section className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
        <h1 className="text-4xl leading-none font-black tracking-tight text-slate-900">Settings &amp; Admin</h1>
        <p className="mt-2 text-sm text-slate-500">Business profile, branch policy, RBAC defaults, device trust, audit controls, and billing setup.</p>
      </section>
      {loading ? <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600">Loading admin settings...</div> : null}

      <section className="grid gap-5 xl:grid-cols-[260px_1fr]">
        <aside className="rounded-[24px] border border-slate-200 bg-white p-3 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          <div className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold ${
                  activeTab === tab.id ? 'bg-[#eef1ff] text-[#2f45ff]' : 'text-slate-600'
                }`}
              >
                <tab.icon size={15} />
                {tab.label}
              </button>
            ))}
          </div>
        </aside>

        <article className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-[0_10px_30px_rgba(15,23,42,0.04)]">
          {activeTab === 'business' ? (
            <div className="space-y-4">
              <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Business Settings</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Legal Name</span>
                  <input
                    value={business.legalName}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, legalName: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Brand Name</span>
                  <input
                    value={business.brandName}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, brandName: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Support Email</span>
                  <input
                    value={business.email}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, email: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Support Phone</span>
                  <input
                    value={business.phone}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, phone: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">GSTIN</span>
                  <input
                    value={business.gstin}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, gstin: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Address</span>
                  <input
                    value={business.address}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, address: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Currency</span>
                  <select
                    value={business.currency}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, currency: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  >
                    <option>INR</option>
                    <option>USD</option>
                    <option>EUR</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Timezone</span>
                  <select
                    value={business.timezone}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, timezone: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  >
                    <option>Asia/Kolkata</option>
                    <option>Asia/Dubai</option>
                    <option>UTC</option>
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => saveSettings('Business')}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white"
              >
                <Save size={14} /> Save Business
              </button>
            </div>
          ) : null}

          {activeTab === 'branch' ? (
            <div className="space-y-4">
              <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Branch Policy</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Default Tax Mode</span>
                  <select
                    value={branchSettings.defaultTax}
                    onChange={(e) => setBranchSettings((prev) => ({ ...prev, defaultTax: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  >
                    <option>GST 18%</option>
                    <option>GST 12%</option>
                    <option>GST 5%</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Default Credit Limit (₹)</span>
                  <input
                    value={branchSettings.creditLimit}
                    onChange={(e) => setBranchSettings((prev) => ({ ...prev, creditLimit: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Allow Negative Stock</span>
                  <div className="grid h-11 grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                    {(['No', 'Yes'] as const).map((value) => {
                      const enabled = value === 'Yes';
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setBranchSettings((prev) => ({ ...prev, allowNegativeStock: enabled }))}
                          className={`rounded-lg text-xs font-semibold ${branchSettings.allowNegativeStock === enabled ? 'bg-[#2f45ff] text-white' : 'text-slate-600'}`}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Opening Hour</span>
                  <input
                    type="time"
                    value={branchSettings.openingHour}
                    onChange={(e) => setBranchSettings((prev) => ({ ...prev, openingHour: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Closing Hour</span>
                  <input
                    type="time"
                    value={branchSettings.closingHour}
                    onChange={(e) => setBranchSettings((prev) => ({ ...prev, closingHour: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
              </div>
              <div className="space-y-2">
                {[
                  ['Stock transfer approval required', 'stockTransferApproval'],
                  ['Lock shift close with variance', 'shiftLockOnClose'],
                ].map(([label, key]) => (
                  <div key={key} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <p className="text-sm font-medium text-slate-700">{label}</p>
                    <button
                      type="button"
                      onClick={() =>
                        setBranchSettings((prev) => ({
                          ...prev,
                          [key]: !prev[key as keyof typeof prev],
                        }))
                      }
                      className={`h-7 w-12 rounded-full border p-1 transition ${
                        branchSettings[key as keyof typeof branchSettings] ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'
                      }`}
                    >
                      <span
                        className={`block h-5 w-5 rounded-full bg-white transition ${
                          branchSettings[key as keyof typeof branchSettings] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => saveSettings('Branch policy')}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white"
              >
                <Save size={14} /> Save Branch Policy
              </button>
            </div>
          ) : null}

          {activeTab === 'rbac' ? (
            <div className="space-y-4">
              <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">RBAC Defaults</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Auto Logout (mins)</span>
                  <input
                    value={rbacDefaults.autoLogoutMins}
                    onChange={(e) => setRbacDefaults((prev) => ({ ...prev, autoLogoutMins: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
              </div>
              <div className="space-y-2">
                {[
                  ['Cashier can apply manual discount', 'cashierCanDiscount'],
                  ['Cashier can process refunds', 'cashierCanRefund'],
                  ['Expense approval required for managers', 'managerNeedsApprovalForExpense'],
                  ['PIN required for bill void', 'pinRequiredForVoid'],
                ].map(([label, key]) => (
                  <div key={key} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <p className="text-sm font-medium text-slate-700">{label}</p>
                    <button
                      type="button"
                      onClick={() =>
                        setRbacDefaults((prev) => ({
                          ...prev,
                          [key]: !prev[key as keyof typeof prev],
                        }))
                      }
                      className={`h-7 w-12 rounded-full border p-1 transition ${
                        rbacDefaults[key as keyof typeof rbacDefaults] ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'
                      }`}
                    >
                      <span
                        className={`block h-5 w-5 rounded-full bg-white transition ${
                          rbacDefaults[key as keyof typeof rbacDefaults] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => saveSettings('RBAC')}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white"
              >
                <KeyRound size={14} /> Save RBAC Defaults
              </button>
            </div>
          ) : null}

          {activeTab === 'devices' ? (
            <div className="space-y-4">
              <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Device Management</h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <table className="min-w-full">
                  <thead className="bg-[#f8fafe]">
                    <tr className="text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      <th className="px-4 py-3">Device</th>
                      <th className="px-4 py-3">Branch</th>
                      <th className="px-4 py-3">Last Seen</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {devices.map((device) => (
                      <tr key={device.id} className="border-t border-slate-100">
                        <td className="px-4 py-3 text-sm font-semibold text-slate-800">{device.name}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{device.branch}</td>
                        <td className="px-4 py-3 text-sm text-slate-600">{device.lastSeen}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              device.status === 'Online' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {device.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => toggleDeviceStatus(device.id)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                            >
                              Toggle
                            </button>
                            <button
                              type="button"
                              onClick={() => revokeDevice(device.id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700"
                            >
                              Revoke
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {devices.length === 0 ? (
                      <tr className="border-t border-slate-100">
                        <td colSpan={5} className="px-4 py-6 text-center text-sm font-medium text-slate-500">
                          No trusted devices configured.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                onClick={() => saveSettings('Device trust')}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white"
              >
                <Save size={14} /> Save Device Policy
              </button>
            </div>
          ) : null}

          {activeTab === 'audit' ? (
            <div className="space-y-4">
              <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Audit Preferences</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Retention Days</span>
                  <input
                    value={auditPrefs.retainDays}
                    onChange={(e) => setAuditPrefs((prev) => ({ ...prev, retainDays: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Alert Email</span>
                  <input
                    value={auditPrefs.alertEmail}
                    onChange={(e) => setAuditPrefs((prev) => ({ ...prev, alertEmail: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
              </div>
              <div className="space-y-2">
                {[
                  ['Alert on high-risk actions', 'alertOnHighRisk'],
                  ['Weekly digest export', 'exportWeeklyDigest'],
                  ['Include IP and device details', 'includeIpAndDevice'],
                ].map(([label, key]) => (
                  <div key={key} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <p className="text-sm font-medium text-slate-700">{label}</p>
                    <button
                      type="button"
                      onClick={() =>
                        setAuditPrefs((prev) => ({
                          ...prev,
                          [key]: !prev[key as keyof typeof prev],
                        }))
                      }
                      className={`h-7 w-12 rounded-full border p-1 transition ${
                        auditPrefs[key as keyof typeof auditPrefs] ? 'border-[#2f45ff] bg-[#2f45ff]' : 'border-slate-300 bg-slate-200'
                      }`}
                    >
                      <span
                        className={`block h-5 w-5 rounded-full bg-white transition ${
                          auditPrefs[key as keyof typeof auditPrefs] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => saveSettings('Audit')}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white"
              >
                <Save size={14} /> Save Audit Preferences
              </button>
            </div>
          ) : null}

          {activeTab === 'subscription' ? (
            <div className="space-y-4">
              <h2 className="text-3xl leading-none font-black tracking-tight text-slate-900">Subscription &amp; Billing</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Plan</span>
                  <select
                    value={subscription.plan}
                    onChange={(e) => setSubscription((prev) => ({ ...prev, plan: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  >
                    <option>Starter</option>
                    <option>Growth</option>
                    <option>Pro</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Billing Cycle</span>
                  <select
                    value={subscription.billingCycle}
                    onChange={(e) => setSubscription((prev) => ({ ...prev, billingCycle: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  >
                    <option>Monthly</option>
                    <option>Quarterly</option>
                    <option>Yearly</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Seats</span>
                  <input
                    value={subscription.seats}
                    onChange={(e) => setSubscription((prev) => ({ ...prev, seats: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Branch Limit</span>
                  <input
                    value={subscription.branchLimit}
                    onChange={(e) => setSubscription((prev) => ({ ...prev, branchLimit: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Next Renewal</span>
                  <input
                    type="date"
                    value={subscription.nextRenewal}
                    onChange={(e) => setSubscription((prev) => ({ ...prev, nextRenewal: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none focus:border-[#2f45ff]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Auto Renewal</span>
                  <div className="grid h-11 grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                    {(['Off', 'On'] as const).map((value) => {
                      const enabled = value === 'On';
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setSubscription((prev) => ({ ...prev, autoRenew: enabled }))}
                          className={`rounded-lg text-xs font-semibold ${subscription.autoRenew === enabled ? 'bg-[#2f45ff] text-white' : 'text-slate-600'}`}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </label>
              </div>
              <button
                type="button"
                onClick={() => saveSettings('Subscription')}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2f45ff] px-4 text-sm font-semibold text-white"
              >
                <Save size={14} /> Save Subscription
              </button>
            </div>
          ) : null}
        </article>
      </section>

      {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{message}</div> : null}
    </div>
  );
}
