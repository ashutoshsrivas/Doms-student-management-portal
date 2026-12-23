'use client';

// Faculty: every published team, grouped by mentor board, and the swap
// requests waiting for their board's approval.

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FiCheck, FiLoader, FiRepeat, FiSearch, FiUsers, FiX } from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import { StaffProject, Swap, SWAP_LABEL, SWAP_TONE, errorOf, fmtDateTime } from './types';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition disabled:opacity-50';
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-700`;
const ghost = `${btn} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`;

type P = { id: string; name: string; registrationNumber: string; section?: string; email?: string };
type BoardRound = {
  round: { id: string; title: string; sessionName: string; swapsOpen: boolean; teamSize: number };
  myBoards: string[];
  isAdmin: boolean;
  projects: StaffProject[];
  teams: { id: string; number: number; projectId: string; board: string | null; members: P[] }[];
  lists: { projectId: string; members: P[] }[];
  swaps: Swap[];
};

const teamText = (t: Swap['requesterTeam']) => (t ? `Team ${t.number} · ${t.projectCode} ${t.projectTitle}` : '—');

// Swap requests with approve / turn down. Used here and on the staff screen.
export function SwapList({ swaps, onDone, showAll }: { swaps: Swap[]; onDone: () => void; showAll?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<'waiting' | 'all'>('waiting');
  const shown = filter === 'waiting' ? swaps.filter((s) => s.status === 'ACCEPTED') : swaps;
  const act = async (s: Swap, kind: 'approve' | 'reject') => {
    let note = '';
    if (kind === 'reject') {
      const r = window.prompt(`Turn down the swap between ${s.requester?.name} and ${s.target?.name}? Add a reason (optional):`, '');
      if (r === null) return;
      note = r;
    }
    setBusy(s.id);
    try {
      const { data } = await apiClient.post(`/projects/swaps/${s.id}/${kind}`, kind === 'reject' ? { note } : {});
      toast.success(data.message);
    } catch (e) {
      toast.error(errorOf(e, 'Something went wrong'));
    } finally {
      setBusy(null);
      onDone();
    }
  };
  const side = (board?: string | null, by?: string | null, canNow?: boolean) => (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${by ? 'bg-emerald-50 text-emerald-700' : canNow ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
      {by ? <FiCheck className="h-3 w-3" /> : null} Board {board || '—'}{by ? ` · ${by}` : ' · waiting'}
    </span>
  );
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {(['waiting', 'all'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === f ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>
            {f === 'waiting' ? `Waiting for approval (${swaps.filter((s) => s.status === 'ACCEPTED').length})` : `All (${swaps.length})`}
          </button>
        ))}
        {showAll && <span className="text-xs text-gray-500">Requests students have not accepted yet appear under All.</span>}
      </div>
      {!shown.length ? <p className="mt-3 text-sm text-gray-500">{filter === 'waiting' ? 'Nothing waiting for approval.' : 'No swap requests yet.'}</p> : (
        <ul className="mt-3 space-y-3">
          {shown.map((s) => {
            const can = s.canApprove || [];
            return (
              <li key={s.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-sm font-semibold text-gray-900">{s.requester?.name} <span className="font-normal text-gray-500">{s.requester?.registrationNumber}</span></p>
                      <p className="text-xs text-gray-600">from {teamText(s.requesterTeam)}</p>
                    </div>
                    <div className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-sm font-semibold text-gray-900">{s.target?.name} <span className="font-normal text-gray-500">{s.target?.registrationNumber}</span></p>
                      <p className="text-xs text-gray-600">from {teamText(s.targetTeam)}</p>
                    </div>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${SWAP_TONE[s.status]}`}>{SWAP_LABEL[s.status]}</span>
                </div>
                {s.message && <p className="mt-2 text-sm italic text-gray-600">“{s.message}”</p>}
                {s.status === 'ACCEPTED' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {side(s.requesterBoard, s.requesterBoardBy, can.includes('requester'))}
                    {(s.requesterBoard || '').toLowerCase() !== (s.targetBoard || '').toLowerCase() && side(s.targetBoard, s.targetBoardBy, can.includes('target'))}
                    <span className="flex-1" />
                    {can.length > 0 ? (
                      <>
                        <button type="button" disabled={busy === s.id} className={primary} onClick={() => act(s, 'approve')}>
                          {busy === s.id ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiCheck className="h-4 w-4" />} Approve
                        </button>
                        <button type="button" disabled={busy === s.id} className={ghost} onClick={() => act(s, 'reject')}><FiX className="h-4 w-4" /> Turn down</button>
                      </>
                    ) : <span className="text-xs text-gray-500">Waiting for the other board</span>}
                  </div>
                )}
                {s.status !== 'ACCEPTED' && (s.decidedBy || s.note) && (
                  <p className="mt-2 text-xs text-gray-500">{s.decidedBy ? `${s.status === 'DONE' ? 'Completed' : 'Decided'} by ${s.decidedBy}` : ''}{s.decidedAt ? ` · ${fmtDateTime(s.decidedAt)}` : ''}{s.note ? ` · ${s.note}` : ''}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function BoardView() {
  const [rounds, setRounds] = useState<BoardRound[] | null>(null);
  const [active, setActive] = useState(0);
  const load = useCallback(() => apiClient.get('/projects/board-view')
    .then(({ data }) => setRounds(data.rounds))
    .catch((e) => { toast.error(errorOf(e, 'Could not load teams')); setRounds([]); }), []);
   
  useEffect(() => { load(); }, [load]);

  if (!rounds) return <div className="flex justify-center py-20"><FiLoader className="h-6 w-6 animate-spin text-gray-400" /></div>;
  if (!rounds.length) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
        <FiUsers className="mx-auto h-10 w-10 text-gray-300" />
        <h1 className="mt-3 text-lg font-bold text-gray-900">No project teams yet</h1>
        <p className="mt-1 text-sm text-gray-500">Teams appear here once they are published.</p>
      </div>
    );
  }
  const r = rounds[Math.min(active, rounds.length - 1)];
  return (
    <div className="space-y-5">
      {rounds.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {rounds.map((x, i) => (
            <button key={x.round.id} type="button" onClick={() => setActive(i)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${i === active ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>{x.round.title}</button>
          ))}
        </div>
      )}
      <RoundBoards key={r.round.id} data={r} reload={load} />
    </div>
  );
}

function RoundBoards({ data, reload }: { data: BoardRound; reload: () => void }) {
  const { round, myBoards, isAdmin, projects, teams, lists, swaps } = data;
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const boards = useMemo(() => [...new Set(teams.map((t) => t.board || '—'))].sort(), [teams]);
  const [board, setBoard] = useState<string>(() => (myBoards[0] && boards.includes(myBoards[0]) ? myBoards[0] : 'all'));
  const [q, setQ] = useState('');
  const waiting = swaps.filter((s) => s.status === 'ACCEPTED' && (s.canApprove || []).length).length;

  const term = q.trim().toLowerCase();
  const shownTeams = teams.filter((t) => board === 'all' || (t.board || '—') === board).filter((t) => {
    if (!term) return true;
    const p = projectById.get(t.projectId);
    return `${p?.code} ${p?.title} ${p?.facultyName} team ${t.number}`.toLowerCase().includes(term)
      || t.members.some((m) => `${m.name} ${m.registrationNumber}`.toLowerCase().includes(term));
  });

  return (
    <>
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{round.sessionName}</p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">{round.title}</h1>
        <p className="mt-2 text-sm text-gray-600">
          {teams.length} teams · {teams.reduce((n, t) => n + t.members.length, 0)} students in teams
          {lists.length ? ` · ${lists.reduce((n, l) => n + l.members.length, 0)} selected on merit` : ''}
          {' · '}{myBoards.length ? <>You are on Board {myBoards.join(', ')}</> : isAdmin ? 'You can approve for every board' : 'You are not on a board yet — ask the programme office to add you'}
        </p>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <FiRepeat className="h-4 w-4 text-blue-600" /> Swap requests
          {waiting > 0 && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">{waiting} for you</span>}
        </h2>
        <p className="mb-3 mt-1 text-sm text-gray-600">
          Both students have agreed. A faculty member from each team&apos;s board approves; on the last approval the two students change teams.
          {!round.swapsOpen && ' Swaps are closed to new requests at the moment.'}
        </p>
        <SwapList swaps={swaps} onDone={reload} />
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-gray-900">Teams</h2>
          <div className="relative w-full sm:w-72">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student, project or team"
              className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {['all', ...boards].map((b) => (
            <button key={b} type="button" onClick={() => setBoard(b)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${board === b ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>
              {b === 'all' ? `All boards (${teams.length})` : `Board ${b} (${teams.filter((t) => (t.board || '—') === b).length})`}{myBoards.includes(b) ? ' ★' : ''}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {shownTeams.map((t) => {
            const p = projectById.get(t.projectId);
            return (
              <div key={t.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-gray-900 px-2.5 py-0.5 text-xs font-bold text-white">Team {t.number}</span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">Board {t.board || '—'}</span>
                  <span className="text-xs text-gray-500">{t.members.length}/{round.teamSize}</span>
                </div>
                <p className="mt-2 text-sm font-semibold text-gray-900">{p?.code} · {p?.title}</p>
                {p?.facultyName && <p className="text-xs text-gray-500">{p.facultyName}</p>}
                <ul className="mt-2 space-y-1">
                  {t.members.map((m) => (
                    <li key={m.id} className="flex justify-between gap-2 text-sm">
                      <span className="truncate text-gray-800">{m.name}</span>
                      <span className="flex-none text-xs text-gray-500">{m.registrationNumber}{m.section ? ` · ${m.section}` : ''}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!shownTeams.length && <p className="text-sm text-gray-500">No team matches.</p>}
        </div>
      </section>

      {lists.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-bold text-gray-900">Selected on merit (no teams)</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {lists.map((l) => {
              const p = projectById.get(l.projectId);
              return (
                <div key={l.projectId} className="rounded-xl border border-violet-200 bg-violet-50/40 p-4">
                  <p className="text-sm font-semibold text-gray-900">{p?.code} · {p?.title} <span className="font-normal text-gray-500">({l.members.length})</span></p>
                  <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                    {l.members.map((m) => (
                      <li key={m.id} className="flex justify-between gap-2 text-sm">
                        <span className="truncate text-gray-800">{m.name}</span>
                        <span className="flex-none text-xs text-gray-500">{m.registrationNumber}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
