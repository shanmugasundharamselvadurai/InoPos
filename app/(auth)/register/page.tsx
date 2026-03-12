'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CircleHelp,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  Star,
  Store,
  User,
} from 'lucide-react';

import { signup } from '@/lib/auth/actions';

type OnboardingStep = 1 | 2 | 3;

const plans = [
  { id: 'starter', name: 'Starter', price: 'Free', note: '1 branch, core billing' },
  { id: 'growth', name: 'Growth', price: '$29/mo', note: 'Multi-branch + credit' },
  { id: 'pro', name: 'Pro', price: '$99/mo', note: 'Advanced analytics + API' },
] as const;

const businessTypes = ['Retail Store', 'Cafe / Bakery', 'Medical Shop', 'Mini Supermarket', 'Mobile Store'] as const;

function StepProgress({ current }: { current: OnboardingStep }) {
  const labels = ['Account', 'Business', 'Select Plan'] as const;

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {labels.map((label, index) => {
          const step = index + 1;
          const active = step <= current;
          return <div key={label} className={`h-1.5 rounded-full ${active ? 'bg-blue-600' : 'bg-slate-200'}`} />;
        })}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-[12px] font-medium">
        {labels.map((label, index) => {
          const step = index + 1;
          return (
            <span key={label} className={step <= current ? 'text-blue-700' : 'text-slate-400'}>
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStep>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [fullName, setFullName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [businessType, setBusinessType] = useState<(typeof businessTypes)[number]>('Retail Store');
  const [selectedPlan, setSelectedPlan] = useState<(typeof plans)[number]['id']>('growth');

  const pageTitle = useMemo(() => {
    if (step === 1) return 'Account Setup';
    if (step === 2) return 'Business Profile';
    return 'Choose Plan';
  }, [step]);

  const canContinue = useMemo(() => {
    if (step === 1) {
      return fullName.trim().length > 1 && tenantName.trim().length > 1 && email.trim().length > 3 && password.length >= 6;
    }
    if (step === 2) {
      return phone.trim().length >= 8 && companyName.trim().length > 2 && businessType.length > 0;
    }
    return selectedPlan.length > 0;
  }, [businessType, companyName, email, fullName, password, phone, selectedPlan, step, tenantName]);

  async function onContinue() {
    setError('');
    if (step < 3) {
      setStep((prev) => (prev + 1) as OnboardingStep);
      return;
    }

    setLoading(true);
    const result = await signup({
      email,
      password,
      fullName,
      tenantName: companyName || tenantName,
    });

    if (result.success) {
      const message = result.note?.trim().length ? result.note : 'Account created successfully. Redirecting to login...';
      setSuccess(message);
      setTimeout(() => {
        router.push('/login');
      }, 1500);
    } else {
      setError(result.error || 'Registration failed');
    }
    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-[#eceef3] px-4 py-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-[1280px]">
        <div className="overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-xl shadow-slate-200/70 lg:grid lg:grid-cols-[390px_1fr]">
          <aside className="relative bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.22)_0%,transparent_36%),linear-gradient(160deg,#1e35ff_0%,#0f24cf_100%)] p-10 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-blue-700">
                <Store size={18} />
              </div>
              <p className="text-3xl font-black tracking-tight">INOTECH</p>
            </div>

            <h2 className="mt-14 text-5xl font-black leading-tight">Smart POS for Smarter Business.</h2>
            <p className="mt-5 max-w-xs text-lg text-blue-100">Join 15,000+ merchants streamlining their operations today.</p>

            <div className="mt-20 rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur">
              <div className="flex gap-1 text-amber-300">
                <Star size={14} fill="currentColor" />
                <Star size={14} fill="currentColor" />
                <Star size={14} fill="currentColor" />
                <Star size={14} fill="currentColor" />
                <Star size={14} fill="currentColor" />
              </div>
              <p className="mt-4 text-lg italic leading-relaxed text-blue-50">
                &quot;Since switching to Inotech, checkout speed increased by 40%. Multi-store management is effortless.&quot;
              </p>
              <p className="mt-5 text-sm font-semibold text-white">Sarah Jenkins</p>
              <p className="text-xs text-blue-100">Retail Manager, TrendyThreads</p>
            </div>

            <p className="mt-8 inline-flex items-center gap-2 text-sm text-blue-100">
              <ShieldCheck size={16} /> Bank-grade security and encryption
            </p>
          </aside>

          <section className="flex min-h-[760px] flex-col">
            <div className="border-b border-slate-100 px-8 py-7">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-blue-600">Step {step} of 3</p>
                  <h1 className="mt-1 text-4xl font-black tracking-tight text-slate-900">{pageTitle}</h1>
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-500"
                >
                  Help <CircleHelp size={14} />
                </button>
              </div>
              <div className="mt-7">
                <StepProgress current={step} />
              </div>
            </div>

            <div className="flex-1 px-8 py-8">
              {success ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-semibold text-emerald-700">{success}</div>
              ) : null}

              {step === 1 ? (
                <div className="space-y-5">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700">Business Owner Name</span>
                    <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                      <User size={16} className="text-slate-400" />
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                        placeholder="e.g. John Doe"
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700">Store / Tenant Name</span>
                    <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                      <Store size={16} className="text-slate-400" />
                      <input
                        value={tenantName}
                        onChange={(e) => setTenantName(e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                        placeholder="e.g. Downtown Plaza Store"
                      />
                    </div>
                  </label>

                  <div className="grid gap-5 md:grid-cols-2">
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-slate-700">Email</span>
                      <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                        <Mail size={16} className="text-slate-400" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                          placeholder="you@shop.com"
                        />
                      </div>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold text-slate-700">Password</span>
                      <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                        <LockKeyhole size={16} className="text-slate-400" />
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                          placeholder="Minimum 6 characters"
                        />
                      </div>
                    </label>
                  </div>
                </div>
              ) : null}

              {step === 2 ? (
                <div className="space-y-6">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700">Mobile Number</span>
                    <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                      <Phone size={16} className="text-slate-400" />
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                        placeholder="+91 98765 43210"
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700">Company Name</span>
                    <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                      <Building2 size={16} className="text-slate-400" />
                      <input
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                        placeholder="Awesome Shop LLC"
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700">Business Type</span>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value as (typeof businessTypes)[number])}
                      className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-900 outline-none"
                    >
                      {businessTypes.map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                  </label>

                  <div className="pt-4">
                    <p className="text-center text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Preview: Next Step Options</p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {plans.map((plan) => {
                        const active = selectedPlan === plan.id;
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => setSelectedPlan(plan.id)}
                            className={`rounded-2xl border px-4 py-4 text-left transition ${
                              active ? 'border-slate-900 bg-slate-50 shadow-sm' : 'border-slate-200 bg-white hover:border-blue-300'
                            }`}
                          >
                            <p className="text-lg font-bold text-slate-900">{plan.name}</p>
                            <p className="mt-1 text-sm font-semibold text-slate-500">{plan.price}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}

              {step === 3 ? (
                <div className="space-y-5">
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Account Summary</p>
                    <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-slate-500">Owner</p>
                        <p className="font-semibold text-slate-900">{fullName}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Store</p>
                        <p className="font-semibold text-slate-900">{companyName || tenantName}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Email</p>
                        <p className="font-semibold text-slate-900">{email}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">Business Type</p>
                        <p className="font-semibold text-slate-900">{businessType}</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    {plans.map((plan) => {
                      const active = selectedPlan === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlan(plan.id)}
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            active ? 'border-blue-600 bg-blue-600 text-white shadow-lg shadow-blue-200' : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <p className="text-base font-bold">{plan.name}</p>
                          <p className={`mt-1 text-sm font-semibold ${active ? 'text-blue-100' : 'text-slate-500'}`}>{plan.price}</p>
                          <p className={`mt-1 text-xs ${active ? 'text-blue-100' : 'text-slate-500'}`}>{plan.note}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {error ? (
                <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</div>
              ) : null}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 px-8 py-6">
              <button
                type="button"
                onClick={() => setStep((prev) => Math.max(1, prev - 1) as OnboardingStep)}
                disabled={step === 1 || loading}
                className="inline-flex h-12 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft size={16} /> Back
              </button>

              <button
                type="button"
                onClick={onContinue}
                disabled={!canContinue || loading}
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? 'Creating Account...' : step === 3 ? 'Create Account' : 'Continue'} <ArrowRight size={16} />
              </button>
            </div>
          </section>
        </div>

        <div className="mt-4 flex items-center justify-center gap-3 text-xs text-slate-500">
          <span>© 2026 Inotech Inc.</span>
          <Link href="/" className="hover:text-blue-700">
            Privacy Policy
          </Link>
        </div>
      </div>
    </main>
  );
}
