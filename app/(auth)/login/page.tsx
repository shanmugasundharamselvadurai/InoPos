'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LockKeyhole, Mail, ShieldCheck, Store } from 'lucide-react';

import { login } from '@/lib/auth/actions';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    const result = await login({ email, password });

    if (result.success) {
      router.push('/dashboard');
      router.refresh();
      return;
    }

    setError(result.error || 'Login failed');
    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-[#eceef3] px-4 py-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-[1080px] overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-xl shadow-slate-200/70 lg:grid lg:grid-cols-[360px_1fr]">
        <aside className="bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.22)_0%,transparent_36%),linear-gradient(160deg,#1e35ff_0%,#0f24cf_100%)] p-10 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-blue-700">
              <Store size={18} />
            </div>
            <p className="text-3xl font-black tracking-tight">INOTECH</p>
          </div>

          <h1 className="mt-16 text-5xl font-black leading-tight">Welcome back.</h1>
          <p className="mt-4 text-lg text-blue-100">Access your SmartPOS control center, branches, and live billing terminal.</p>

          <div className="mt-16 rounded-2xl border border-white/20 bg-white/10 p-5">
            <p className="text-sm font-semibold text-blue-100">Multi-tenant secure sign in</p>
            <p className="mt-2 text-sm text-blue-50">Tenant isolation, RLS enforcement, and server-side policy checks are active.</p>
          </div>

          <p className="mt-8 inline-flex items-center gap-2 text-sm text-blue-100">
            <ShieldCheck size={16} /> Bank-grade security and encryption
          </p>
        </aside>

        <section className="flex min-h-[680px] flex-col justify-between p-8 lg:p-10">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.14em] text-blue-600">Secure Login</p>
            <h2 className="mt-2 text-4xl font-black tracking-tight text-slate-900">SmartPOS Console</h2>
            <p className="mt-2 text-sm text-slate-500">Enter your credentials to continue.</p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-slate-700">Email</span>
                <div className="flex h-12 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
                  <Mail size={16} className="text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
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
                    required
                    className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none"
                    placeholder="Enter password"
                  />
                </div>
              </label>

              {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</div> : null}

              <button
                type="submit"
                disabled={loading}
                className="h-12 w-full rounded-2xl bg-blue-600 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? 'Signing in...' : 'Continue to Dashboard'}
              </button>

              <div className="text-right">
                <Link href="/forgot-password" className="text-sm font-semibold text-blue-700 hover:text-blue-800">
                  Forgot password?
                </Link>
              </div>
            </form>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              <p className="font-semibold uppercase tracking-[0.14em] text-slate-500">Demo hint</p>
              <p className="mt-2">Use your registered tenant owner credentials. After login, you will land on branch setup/dashboard flow.</p>
            </div>
            <div className="flex items-center justify-between text-sm">
              <Link href="/register" className="font-semibold text-blue-700 hover:text-blue-800">
                Create account
              </Link>
              <Link href="/test-isolation" className="text-slate-500 hover:text-blue-700">
                Test isolation
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
