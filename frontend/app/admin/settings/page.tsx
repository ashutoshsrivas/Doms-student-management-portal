'use client';

// Portal settings an admin can change. For now, the email account the
// portal sends from — password-reset links go out through it.

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiMail, FiSend, FiSave, FiCheckCircle, FiAlertTriangle, FiLoader } from 'react-icons/fi';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import DashboardLayout from '@/app/components/DashboardLayout';
import apiClient from '@/app/lib/apiClient';
import useAuthStore from '@/app/store/authStore';

type Mail = {
  host: string;
  port: number | string;
  secure: boolean;
  user: string;
  fromName: string;
  fromEmail: string;
  passwordSet: boolean;
  configured: boolean;
};

const field = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-blue-400 focus:outline-none';
const label = 'mb-1 block text-xs font-semibold text-gray-600';
const errorOf = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

function SettingsInner() {
  const me = useAuthStore((s) => s.user);
  const [mail, setMail] = useState<Mail | null>(null);
  const [password, setPassword] = useState('');
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);

  useEffect(() => {
    apiClient.get('/settings/mail')
      .then(({ data }) => setMail(data.mail))
      .catch((e) => toast.error(errorOf(e, 'Could not load the settings')));
  }, []);

  if (!mail) {
    return <div className="flex justify-center py-20"><FiLoader className="h-6 w-6 animate-spin text-gray-400" /></div>;
  }

  const set = (patch: Partial<Mail>) => setMail({ ...mail, ...patch });
  const body = () => ({ ...mail, password });

  const save = async () => {
    setBusy('save');
    try {
      const { data } = await apiClient.put('/settings/mail', body());
      setMail(data.mail);
      setPassword('');
      toast.success(data.message);
    } catch (e) {
      toast.error(errorOf(e, 'Could not save'));
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    try {
      const { data } = await apiClient.post('/settings/mail/test', { ...body(), to: testTo || me?.email });
      toast.success(data.message);
    } catch (e) {
      toast.error(errorOf(e, 'Could not send the test'), { duration: 7000 });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">Portal-wide settings. Only admins can see this page.</p>
      </div>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FiMail className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-gray-900">Email account</h2>
              <p className="text-sm text-gray-500">
                The portal sends password-reset links from this account.
              </p>
            </div>
          </div>
          {mail.configured && mail.passwordSet ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
              <FiCheckCircle className="h-3.5 w-3.5" /> Set up
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
              <FiAlertTriangle className="h-3.5 w-3.5" /> {mail.configured ? 'Password needed' : 'Not set up — reset emails cannot be sent'}
            </span>
          )}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="user">Email address</label>
            <input id="user" className={field} value={mail.user} autoComplete="off"
              onChange={(e) => set({ user: e.target.value, ...(mail.fromEmail === mail.user ? { fromEmail: e.target.value } : {}) })}
              placeholder="info@example.com" />
          </div>
          <div>
            <label className={label} htmlFor="pass">Password</label>
            <input id="pass" type="password" className={field} value={password} autoComplete="new-password"
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mail.passwordSet ? 'Saved — leave blank to keep it' : 'The email account password'} />
          </div>
          <div>
            <label className={label} htmlFor="host">Mail server (SMTP)</label>
            <input id="host" className={field} value={mail.host} onChange={(e) => set({ host: e.target.value })}
              placeholder="smtp.hostinger.com" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="port">Port</label>
              <input id="port" inputMode="numeric" className={field} value={mail.port}
                onChange={(e) => set({ port: e.target.value.replace(/\D/g, '').slice(0, 5) })} />
            </div>
            <div>
              <label className={label} htmlFor="sec">Security</label>
              <select id="sec" className={field} value={mail.secure ? 'ssl' : 'starttls'}
                onChange={(e) => set({ secure: e.target.value === 'ssl', port: e.target.value === 'ssl' ? 465 : 587 })}>
                <option value="ssl">SSL (465)</option>
                <option value="starttls">STARTTLS (587)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={label} htmlFor="fromName">Sender name</label>
            <input id="fromName" className={field} value={mail.fromName} onChange={(e) => set({ fromName: e.target.value })}
              placeholder="GESoM Portal" />
          </div>
          <div>
            <label className={label} htmlFor="fromEmail">Sent from address</label>
            <input id="fromEmail" className={field} value={mail.fromEmail} onChange={(e) => set({ fromEmail: e.target.value })}
              placeholder="Usually the same as the email address" />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-1 items-end gap-2">
            <div className="flex-1">
              <label className={label} htmlFor="testTo">Send a test to</label>
              <input id="testTo" className={field} value={testTo} onChange={(e) => setTestTo(e.target.value)}
                placeholder={me?.email || 'your@email'} />
            </div>
            <button type="button" onClick={test} disabled={!!busy}
              className="inline-flex flex-none items-center gap-1.5 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              {busy === 'test' ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiSend className="h-4 w-4" />} Test
            </button>
          </div>
          <button type="button" onClick={save} disabled={!!busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {busy === 'save' ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiSave className="h-4 w-4" />} Save
          </button>
        </div>
        <p className="mt-3 text-xs text-gray-400">
          The test uses what is on screen, so you can check a new password before saving it. The password is stored encrypted and is never shown again.
        </p>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <ProtectedRoute requiredRoles={['ADMIN']} deniedRoles={['COORDINATOR']}>
      <DashboardLayout>
        <SettingsInner />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
