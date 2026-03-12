'use client';

import Link from 'next/link';
import { useState } from 'react';

import { createClient } from '@/lib/supabase/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function sendResetLink() {
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    setMessage('');

    const supabase = createClient();
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), redirectTo ? { redirectTo } : undefined);

    if (resetError) {
      setError(resetError.message);
    } else {
      setMessage('Password reset link sent. Please check your inbox.');
    }
    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-[#eceef3] px-4 py-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-[680px] rounded-[28px] border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/70">
        <h1 className="text-3xl font-black tracking-tight text-slate-900">Forgot Password</h1>
        <p className="mt-2 text-sm text-slate-600">Enter your registered email. We will send a reset link.</p>

        <form className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-700">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-900 outline-none focus:border-blue-400"
              placeholder="you@shop.com"
            />
          </label>

          <button
            type="button"
            onClick={() => void sendResetLink()}
            disabled={loading}
            className="h-12 w-full rounded-2xl bg-blue-600 text-sm font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700"
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        {message ? <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p> : null}

        <div className="mt-5 text-sm">
          <Link href="/login" className="font-semibold text-blue-700 hover:text-blue-800">
            Back to Login
          </Link>
        </div>
      </div>
    </main>
  );
}
