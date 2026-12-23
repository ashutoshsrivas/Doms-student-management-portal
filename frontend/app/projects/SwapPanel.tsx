'use client';

// Students, once teams are published: ask a student in another team to swap
// places, answer requests, and follow them through faculty approval.

import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheck, FiLoader, FiRepeat, FiSearch, FiX } from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import { StudentRound, Swap, SWAP_LABEL, SWAP_TONE, errorOf, fmtDateTime } from './types';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50';
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-700`;
const ghost = `${btn} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`;

type OptionTeam = {
  id: string; number: number; projectId: string; projectCode: string; projectTitle: string;
  members: { id: string; name: string; registrationNumber: string; section: string }[];
};

const teamLabel = (t?: { number: number; projectCode: string; projectTitle: string } | null) =>
  t ? `Team ${t.number} · ${t.projectCode} ${t.projectTitle}` : '—';

export default function SwapPanel({ data, onRefresh }: { data: StudentRound; onRefresh: () => Promise<void> }) {
  const { round, team } = data;
  const swaps = data.swaps || [];
  const [busy, setBusy] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const incoming = swaps.filter((s) => !s.mine && s.status === 'REQUESTED');
  const outgoing = swaps.find((s) => s.mine && ['REQUESTED', 'ACCEPTED'].includes(s.status));
  const history = swaps.filter((s) => !incoming.includes(s) && s !== outgoing);

  if (!round.swapsOpen || !team) {
    return swaps.length ? <SwapHistory swaps={swaps} /> : null;
  }

  const act = async (fn: () => Promise<{ data: { message?: string } }>) => {
    setBusy(true);
    try {
      const { data: r } = await fn();
      if (r?.message) toast.success(r.message);
      await onRefresh();
    } catch (e) {
      toast.error(errorOf(e, 'Something went wrong'));
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiRepeat className="h-4 w-4 text-blue-600" /> Swap with a student in another team</h2>
          <p className="mt-1 max-w-2xl text-sm text-gray-600">
            Ask a student to trade places with you. If they accept, faculty from both teams&apos; boards approve it, and then you move into each other&apos;s teams.
          </p>
        </div>
        {!outgoing && <button type="button" className={primary} onClick={() => setBrowsing(true)}><FiSearch className="h-4 w-4" /> Find a student</button>}
      </div>

      {incoming.length > 0 && (
        <div className="mt-4 space-y-3">
          {incoming.map((s) => (
            <div key={s.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-sm text-gray-700"><b className="text-gray-900">{s.requester?.name}</b> ({s.requester?.registrationNumber}) asks to swap with you.</p>
              <p className="mt-1 text-sm text-gray-600">You would move to <b>{teamLabel(s.requesterTeam)}</b>, and they would take your place in your team.</p>
              {s.message && <p className="mt-2 rounded-lg bg-white px-3 py-2 text-sm italic text-gray-700">“{s.message}”</p>}
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy} className={primary} onClick={() => act(() => apiClient.post(`/projects/swaps/${s.id}/respond`, { accept: true }))}><FiCheck className="h-4 w-4" /> Accept</button>
                <button type="button" disabled={busy} className={ghost} onClick={() => act(() => apiClient.post(`/projects/swaps/${s.id}/respond`, { accept: false }))}>Decline</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {outgoing && (
        <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-gray-700">You asked <b className="text-gray-900">{outgoing.target?.name}</b> to swap — you would move to <b>{teamLabel(outgoing.targetTeam)}</b>.</p>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${SWAP_TONE[outgoing.status]}`}>{SWAP_LABEL[outgoing.status]}</span>
          </div>
          <Steps swap={outgoing} />
          <button type="button" disabled={busy} className={`${ghost} mt-3`} onClick={() => window.confirm('Cancel this swap request?') && act(() => apiClient.post(`/projects/swaps/${outgoing.id}/cancel`))}>Cancel request</button>
        </div>
      )}

      {history.length > 0 && <SwapHistory swaps={history} compact />}

      {browsing && (
        <SwapBrowser roundId={round.id} myTeamId={team.id} onClose={() => setBrowsing(false)}
          onSent={async () => { setBrowsing(false); await onRefresh(); }} />
      )}
    </section>
  );
}

function Steps({ swap }: { swap: Swap }) {
  const accepted = swap.status !== 'REQUESTED';
  const a = swap.approvals || { requester: false, target: false };
  const step = (done: boolean, label: string) => (
    <li className={`flex items-center gap-1.5 ${done ? 'text-emerald-700' : 'text-gray-500'}`}>
      <span className={`flex h-4 w-4 items-center justify-center rounded-full ${done ? 'bg-emerald-600 text-white' : 'border border-gray-300'}`}>{done && <FiCheck className="h-3 w-3" />}</span>
      {label}
    </li>
  );
  return (
    <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
      {step(accepted, `${swap.target?.name?.split(' ')[0] || 'Student'} accepts`)}
      {step(a.requester, 'Faculty approval (your team)')}
      {step(a.target, 'Faculty approval (their team)')}
    </ol>
  );
}

function SwapHistory({ swaps, compact }: { swaps: Swap[]; compact?: boolean }) {
  return (
    <div className={compact ? 'mt-5' : 'rounded-2xl border border-gray-200 bg-white p-5'}>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Earlier swap requests</h3>
      <ul className="mt-2 divide-y divide-gray-100">
        {swaps.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="text-gray-700">{s.mine ? <>You → <b>{s.target?.name}</b></> : <><b>{s.requester?.name}</b> → you</>}</span>
            <span className="flex items-center gap-2">
              <span className="text-xs text-gray-400">{fmtDateTime(s.decidedAt || s.createdAt)}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${SWAP_TONE[s.status]}`}>{SWAP_LABEL[s.status]}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SwapBrowser({ roundId, myTeamId, onClose, onSent }: { roundId: string; myTeamId: string; onClose: () => void; onSent: () => void }) {
  const [teams, setTeams] = useState<OptionTeam[] | null>(null);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<{ team: OptionTeam; id: string; name: string } | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient.get(`/projects/rounds/${roundId}/swap-options`)
      .then(({ data }) => setTeams(data.teams))
      .catch((e) => { toast.error(errorOf(e, 'Could not load teams')); onClose(); });
  }, [roundId, onClose]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (teams || []).filter((t) => t.id !== myTeamId).filter((t) => !term
      || `${t.projectCode} ${t.projectTitle} team ${t.number}`.toLowerCase().includes(term)
      || t.members.some((m) => `${m.name} ${m.registrationNumber}`.toLowerCase().includes(term)));
  }, [teams, q, myTeamId]);

  const send = async () => {
    if (!pick) return;
    setBusy(true);
    try {
      await apiClient.post(`/projects/rounds/${roundId}/swaps`, { targetId: pick.id, message });
      toast.success(`Request sent to ${pick.name}`);
      onSent();
    } catch (e) {
      toast.error(errorOf(e, 'Could not send the request'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-t-2xl bg-white sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h3 className="text-base font-bold text-gray-900">{pick ? 'Send swap request' : 'Find a student to swap with'}</h3>
          <button type="button" aria-label="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" onClick={onClose}><FiX className="h-5 w-5" /></button>
        </div>
        {pick ? (
          <div className="space-y-4 p-5">
            <p className="text-sm text-gray-700">You will ask <b>{pick.name}</b> to swap. If they accept and faculty approve, you move to <b>Team {pick.team.number} · {pick.team.projectCode} {pick.team.projectTitle}</b>, and they move to your team.</p>
            <label className="block text-sm font-semibold text-gray-700">Message (optional)
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3}
                className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-normal focus:border-blue-500 focus:outline-none" placeholder="Why you would like to swap" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={ghost} onClick={() => setPick(null)}>Back</button>
              <button type="button" disabled={busy} className={primary} onClick={send}>{busy && <FiLoader className="h-4 w-4 animate-spin" />} Send request</button>
            </div>
          </div>
        ) : (
          <>
            <div className="border-b border-gray-100 px-5 py-3">
              <div className="relative">
                <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, registration no or project"
                  className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {!teams ? <p className="flex items-center gap-2 text-sm text-gray-500"><FiLoader className="h-4 w-4 animate-spin" /> Loading teams…</p>
                : !shown.length ? <p className="text-sm text-gray-500">No team matches.</p>
                  : shown.map((t) => (
                    <div key={t.id} className="rounded-xl border border-gray-200 p-3">
                      <p className="text-sm font-semibold text-gray-900">Team {t.number} · {t.projectCode} {t.projectTitle}</p>
                      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {t.members.map((m) => (
                          <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-gray-900">{m.name}</span>
                              <span className="block text-xs text-gray-500">{m.registrationNumber}{m.section ? ` · ${m.section}` : ''}</span>
                            </span>
                            <button type="button" className="flex-none rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                              onClick={() => setPick({ team: t, id: m.id, name: m.name })}>Ask to swap</button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
