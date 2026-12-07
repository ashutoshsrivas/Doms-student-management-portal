'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { FiLock, FiEye, FiEyeOff } from 'react-icons/fi';
import AuthShell, { API_BASE, buttonClass, inputClass } from '../AuthShell';

function ResetForm() {
  const router = useRouter();
  const token = useSearchParams().get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return (
      <AuthShell title="This link doesn't work">
        <p className="text-center text-sm leading-relaxed text-gray-700">
          The reset link is incomplete or has been changed. Ask for a new one.
        </p>
        <Link href="/auth/forgot-password" className={`${buttonClass} mt-6`}>Get a new link</Link>
      </AuthShell>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { setError('Use at least 8 characters'); return; }
    if (password !== confirm) { setError('The two passwords do not match'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.message || 'Could not set the new password.'); return; }
      toast.success(data.message || 'Password changed');
      router.push('/auth/login');
    } catch {
      setError('Could not reach the portal. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Set a new password" subtitle="At least 8 characters.">
      <form onSubmit={submit} className="space-y-5">
        {(['New password', 'Type it again'] as const).map((label, i) => (
          <div key={label}>
            <label htmlFor={`p${i}`} className="block text-[13px] font-semibold text-gray-700 mb-1.5">{label}</label>
            <div className="relative">
              <FiLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
              <input
                id={`p${i}`}
                type={show ? 'text' : 'password'}
                autoFocus={i === 0}
                autoComplete="new-password"
                value={i === 0 ? password : confirm}
                onChange={(e) => (i === 0 ? setPassword : setConfirm)(e.target.value)}
                className={`${inputClass} pr-11`}
                disabled={busy}
              />
              {i === 0 && (
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {show ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>
        ))}
        {error && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">
            {error}
            {/expired|already used|not valid/i.test(error) && (
              <> <Link href="/auth/forgot-password" className="font-semibold underline">Get a new link</Link></>
            )}
          </p>
        )}
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy ? 'Saving…' : 'Set new password'}
        </button>
      </form>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f2f2f7]" />}>
      <ResetForm />
    </Suspense>
  );
}
