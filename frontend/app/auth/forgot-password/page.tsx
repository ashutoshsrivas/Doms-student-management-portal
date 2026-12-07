'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FiMail, FiCheckCircle } from 'react-icons/fi';
import AuthShell, { API_BASE, buttonClass, inputClass } from '../AuthShell';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { setError('Enter the email you sign in with'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.message || 'Something went wrong. Please try again.'); return; }
      setSent(data.message);
    } catch {
      setError('Could not reach the portal. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthShell title="Check your email">
        <div className="text-center">
          <FiCheckCircle className="mx-auto h-10 w-10 text-green-500" />
          <p className="mt-4 text-sm leading-relaxed text-gray-700">{sent}</p>
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            Nothing after a few minutes? Look in your spam folder, and make sure you used the email you sign in with.
          </p>
          <Link href="/auth/login" className={`${buttonClass} mt-6`}>Back to sign in</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="We'll email you a link to set a new one.">
      <form onSubmit={submit} className="space-y-5">
        <div>
          <label htmlFor="email" className="block text-[13px] font-semibold text-gray-700 mb-1.5">Email Address</label>
          <div className="relative">
            <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
            <input
              id="email"
              type="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputClass}
              disabled={busy}
            />
          </div>
        </div>
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
        <p className="text-center text-[13px] text-gray-500">
          Remembered it? <Link href="/auth/login" className="font-medium text-[#007AFF]">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
