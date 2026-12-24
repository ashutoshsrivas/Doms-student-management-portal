'use client';

// Faculty: every published team, grouped by mentor board, and the swap
// requests waiting for their board's approval.

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  FiCheck, FiLoader, FiRepeat, FiSearch, FiUsers, FiX, FiDownload, FiMessageSquare, FiEdit3, FiBell, FiTrash2, FiPlus, FiPaperclip,
} from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import { StaffProject, Swap, SWAP_LABEL, SWAP_TONE, BoardPost, ChatMessage, Criterion, errorOf, fmtDateTime } from './types';
import { PostItem, ChatBubble } from './TeamSpace';
import ProjectDetail, { uploadFiles } from './ProjectDetail';
import { FILE_ACCEPT } from './types';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition disabled:opacity-50';
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-700`;
const ghost = `${btn} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`;

type P = { id: string; name: string; registrationNumber: string; section?: string; email?: string };
type BoardRound = {
  round: { id: string; title: string; sessionName: string; swapsOpen: boolean; teamSize: number };
  myBoards: string[];
  isAdmin: boolean;
  projects: (StaffProject & { proposedByMe?: boolean; files?: number })[];
  teams: { id: string; number: number; projectId: string; board: string | null; members: P[] }[];
  lists: { projectId: string; members: P[] }[];
  swaps: Swap[];
  posts: BoardPost[];
  rubric: Criterion[];
  assessed: Record<string, { faculty: number; byMe: boolean }>;
  messages: Record<string, number>;
  chatOpen: boolean;
};

const teamText = (t: Swap['requesterTeam']) => (t ? `Team ${t.number} · ${t.projectCode} ${t.projectTitle}` : '—');

// Every swap request: who asked whom, and who allowed it, when.
export function exportLedger(swaps: Swap[]) {
  const when = (v?: string | null) => (v ? new Date(v).toLocaleString('en-IN') : '');
  const rows = swaps.map((s) => ({
    Requested: when(s.createdAt),
    'Asked by': s.requester?.name || '',
    'Asked by reg no': s.requester?.registrationNumber || '',
    'From team': s.requesterTeam ? `Team ${s.requesterTeam.number} · ${s.requesterTeam.projectCode} ${s.requesterTeam.projectTitle}` : '',
    'Swap with': s.target?.name || '',
    'Swap with reg no': s.target?.registrationNumber || '',
    'Their team': s.targetTeam ? `Team ${s.targetTeam.number} · ${s.targetTeam.projectCode} ${s.targetTeam.projectTitle}` : '',
    Status: SWAP_LABEL[s.status],
    'Student answered': when(s.respondedAt),
    'Board (asker)': s.requesterBoard || '',
    'Approved for asker board by': s.requesterBoardBy || '',
    'Approved at (asker board)': when(s.requesterBoardAt),
    'Board (other)': s.targetBoard || '',
    'Approved for other board by': (s.requesterBoard || '').toLowerCase() === (s.targetBoard || '').toLowerCase() ? '(same board)' : s.targetBoardBy || '',
    'Approved at (other board)': when(s.targetBoardAt),
    'Completed / decided by': s.decidedBy || '',
    'Decided at': when(s.decidedAt),
    Note: s.note || '',
    Message: s.message || '',
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Swap ledger');
  XLSX.writeFile(wb, `swap-ledger-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// Swap requests with approve / turn down. Used here and on the staff screen.
export function SwapList({ swaps, onDone, showAll }: { swaps: Swap[]; onDone: () => void; showAll?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<'waiting' | 'all'>(swaps.some((s) => s.status === 'ACCEPTED') ? 'waiting' : 'all');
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
        {swaps.length > 0 && (
          <button type="button" onClick={() => exportLedger(swaps)} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50">
            <FiDownload className="h-3.5 w-3.5" /> Swap ledger (Excel)
          </button>
        )}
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

type BTab = 'teams' | 'projects' | 'swaps' | 'notices' | 'assess';

function RoundBoards({ data, reload }: { data: BoardRound; reload: () => void }) {
  const { round, myBoards, isAdmin, projects, teams, lists, swaps, posts, rubric, assessed, messages } = data;
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const boards = useMemo(() => [...new Set(teams.map((t) => t.board || '—'))].sort(), [teams]);
  const [tab, setTab] = useState<BTab>('teams');
  const [board, setBoard] = useState<string>(() => (myBoards[0] && boards.includes(myBoards[0]) ? myBoards[0] : 'all'));
  const [q, setQ] = useState('');
  const [chatFor, setChatFor] = useState<BoardRound['teams'][number] | null>(null);
  const [markFor, setMarkFor] = useState<string | null>(null);
  const [projectFor, setProjectFor] = useState<string | null>(null);
  const waiting = swaps.filter((s) => s.status === 'ACCEPTED' && (s.canApprove || []).length).length;
  const teamName = (id: string) => {
    const t = teams.find((x) => x.id === id);
    const p = t && projectById.get(t.projectId);
    return t ? `Team ${t.number} · ${p?.code || ''}` : '';
  };

  const term = q.trim().toLowerCase();
  const shownTeams = teams.filter((t) => board === 'all' || (t.board || '—') === board).filter((t) => {
    if (!term) return true;
    const p = projectById.get(t.projectId);
    return `${p?.code} ${p?.title} team ${t.number}`.toLowerCase().includes(term)
      || t.members.some((m) => `${m.name} ${m.registrationNumber}`.toLowerCase().includes(term));
  });
  const boardChips = (
    <div className="mt-3 flex flex-wrap gap-2">
      {['all', ...boards].map((b) => (
        <button key={b} type="button" onClick={() => setBoard(b)}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${board === b ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>
          {b === 'all' ? `All boards (${teams.length})` : `Board ${b} (${teams.filter((t) => (t.board || '—') === b).length})`}{myBoards.includes(b) ? ' ★' : ''}
        </button>
      ))}
    </div>
  );
  const search = (
    <div className="relative w-full sm:w-72">
      <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student, project or team"
        className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
    </div>
  );
  const marked = teams.filter((t) => assessed[t.id]?.byMe).length;

  return (
    <>
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{round.sessionName}</p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">{round.title}</h1>
        <p className="mt-2 text-sm text-gray-600">
          {teams.length} teams · {teams.reduce((n, t) => n + t.members.length, 0)} students in teams
          {lists.length ? ` · ${lists.reduce((n, l) => n + l.members.length, 0)} selected on merit` : ''}
          {' · '}{myBoards.length ? <>You are on Board {myBoards.join(', ')}</> : isAdmin ? 'You can act for every board' : 'You are not on a board yet — ask the programme office to add you'}
        </p>
      </section>

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
        {([
          ['teams', `Teams (${teams.length})`],
          ['projects', `Projects (${projects.length})`],
          ['swaps', `Swaps${waiting ? ` (${waiting} for you)` : ''}`],
          ['notices', `Notices & meetings (${posts.length})`],
          ['assess', `Assessment (${marked}/${teams.length})`],
        ] as [BTab, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${tab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>{l}</button>
        ))}
      </div>

      {tab === 'swaps' && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiRepeat className="h-4 w-4 text-blue-600" /> Swap requests</h2>
          <p className="mb-3 mt-1 text-sm text-gray-600">
            Once both students agree, a faculty member from each team&apos;s board approves (one approval when both teams are on the same board). On the last approval the students change teams.
            {!round.swapsOpen && ' Swapping is turned off at the moment.'}
          </p>
          <SwapList swaps={swaps} onDone={reload} />
        </section>
      )}

      {tab === 'projects' && <ProjectsList data={data} boards={boards} onOpen={setProjectFor} />}

      {tab === 'notices' && <Notices data={data} boards={boards} teamName={teamName} reload={reload} />}

      {(tab === 'teams' || tab === 'assess') && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">{tab === 'teams' ? 'Teams' : 'Assess a team'}</h2>
              {tab === 'assess' && (
                <p className="mt-1 text-sm text-gray-600">
                  {rubric.length
                    ? <>Open any team and mark each student on the rubric ({rubric.map((c) => `${c.name} /${c.max}`).join(', ')}). Students never see marks. A student&apos;s final mark is the average of every faculty member who marked them.</>
                    : <span className="font-medium text-amber-700">The programme office has not set the rubric yet.</span>}
                </p>
              )}
            </div>
            {search}
          </div>
          {boardChips}
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {shownTeams.map((t) => {
              const p = projectById.get(t.projectId);
              const a = assessed[t.id];
              return (
                <div key={t.id} className={`rounded-xl border p-4 ${tab === 'assess' && a?.byMe ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-gray-900 px-2.5 py-0.5 text-xs font-bold text-white">Team {t.number}</span>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">Board {t.board || '—'}</span>
                    <span className="text-xs text-gray-500">{t.members.length}/{round.teamSize}</span>
                    {a?.faculty ? <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">{a.byMe ? 'Marked by you' : 'Marked'} · {a.faculty} faculty</span> : null}
                  </div>
                  <button type="button" onClick={() => p && setProjectFor(p.id)} className="mt-2 block text-left text-sm font-semibold text-gray-900 hover:text-blue-700 hover:underline">
                    {p?.code} · {p?.title}
                  </button>
                  <ul className="mt-2 space-y-1">
                    {t.members.map((m) => (
                      <li key={m.id} className="flex justify-between gap-2 text-sm">
                        <span className="truncate text-gray-800">{m.name}</span>
                        <span className="flex-none text-xs text-gray-500">{m.registrationNumber}{m.section ? ` · ${m.section}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {tab === 'assess' ? (
                      <button type="button" disabled={!rubric.length} onClick={() => setMarkFor(t.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                        <FiEdit3 className="h-3.5 w-3.5" /> {a?.byMe ? 'Edit my marks' : 'Mark students'}
                      </button>
                    ) : (
                      <button type="button" onClick={() => setChatFor(t)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                        <FiMessageSquare className="h-3.5 w-3.5" /> Team chat ({messages[t.id] || 0})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {!shownTeams.length && <p className="text-sm text-gray-500">No team matches.</p>}
          </div>
        </section>
      )}

      {tab === 'teams' && lists.length > 0 && (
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

      {chatFor && <ChatModal team={chatFor} label={teamName(chatFor.id)} onClose={() => setChatFor(null)} />}
      {projectFor && <ProjectDetail projectId={projectFor} onClose={() => { setProjectFor(null); reload(); }} />}
      {markFor && <MarkModal teamId={markFor} onClose={() => setMarkFor(null)} onSaved={() => { setMarkFor(null); reload(); }} />}
    </>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div className={`flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white sm:rounded-2xl ${wide ? 'max-w-4xl' : 'max-w-2xl'}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h3 className="text-base font-bold text-gray-900">{title}</h3>
          <button type="button" aria-label="Close" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" onClick={onClose}><FiX className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ChatModal({ team, label, onClose }: { team: { id: string }; label: string; onClose: () => void }) {
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null);
  const [canHide, setCanHide] = useState(false);
  const load = useCallback(() => apiClient.get(`/projects/teams/${team.id}/messages`)
    .then(({ data }) => { setMsgs(data.messages); setCanHide(data.canHide); })
    .catch((e) => { toast.error(errorOf(e, 'Could not load the chat')); setMsgs([]); }), [team.id]);
   
  useEffect(() => { load(); }, [load]);
  const toggle = async (m: ChatMessage) => {
    try {
      await apiClient.post(`/projects/messages/${m.id}/hide`, { hide: !m.hidden });
      await load();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change it'));
    }
  };
  return (
    <Modal title={`${label} — team chat`} onClose={onClose}>
      <div className="flex-1 space-y-2 overflow-y-auto bg-gray-50 p-4">
        {!msgs ? <FiLoader className="mx-auto h-5 w-5 animate-spin text-gray-400" />
          : !msgs.length ? <p className="py-8 text-center text-sm text-gray-400">No messages in this team yet.</p>
            : msgs.map((m) => <ChatBubble key={m.id} m={m} staff onToggle={canHide ? () => toggle(m) : undefined} />)}
      </div>
      <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">Staff can read every team&apos;s chat. Students are told the chat is monitored.</p>
    </Modal>
  );
}

type MarkStudent = { id: string; name: string; registrationNumber: string; scores: Record<string, number>; comment: string };
function MarkModal({ teamId, onClose, onSaved }: { teamId: string; onClose: () => void; onSaved: () => void }) {
  const [info, setInfo] = useState<{ team: { number: number; projectCode: string; projectTitle: string; board: string | null }; rubric: Criterion[] } | null>(null);
  const [rows, setRows] = useState<(Omit<MarkStudent, 'scores'> & { scores: Record<string, string> })[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    apiClient.get(`/projects/teams/${teamId}/assessment`).then(({ data }) => {
      setInfo({ team: data.team, rubric: data.rubric });
      setRows(data.students.map((s: MarkStudent) => ({ ...s, scores: Object.fromEntries(Object.entries(s.scores).map(([k, v]) => [k, String(v)])) })));
    }).catch((e) => { toast.error(errorOf(e, 'Could not open the team')); onClose(); });
  }, [teamId, onClose]);
  const set = (i: number, key: string, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, scores: { ...r.scores, [key]: v } } : r)));
  const total = (r: { scores: Record<string, string> }) => (info?.rubric || []).reduce((n, c) => n + (Number(r.scores[c.id]) || 0), 0);
  const max = (info?.rubric || []).reduce((n, c) => n + Number(c.max), 0);
  const bad = rows.some((r) => (info?.rubric || []).some((c) => r.scores[c.id] !== undefined && r.scores[c.id] !== '' && (Number.isNaN(Number(r.scores[c.id])) || Number(r.scores[c.id]) < 0 || Number(r.scores[c.id]) > c.max)));
  const save = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.put(`/projects/teams/${teamId}/assessment`, { students: rows });
      toast.success(data.message);
      onSaved();
    } catch (e) {
      toast.error(errorOf(e, 'Could not save'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal wide title={info ? `Team ${info.team.number} · ${info.team.projectCode} ${info.team.projectTitle}` : 'Loading…'} onClose={onClose}>
      {!info ? <div className="p-8"><FiLoader className="mx-auto h-5 w-5 animate-spin text-gray-400" /></div> : (
        <>
          <div className="flex-1 overflow-auto p-5">
            <p className="mb-3 text-sm text-gray-600">Your marks only. Students do not see them. Leave a row blank to skip a student.</p>
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                  <th className="py-2 pr-3 font-semibold">Student</th>
                  {info.rubric.map((c) => <th key={c.id} className="px-2 py-2 font-semibold" title={c.description || ''}>{c.name} <span className="font-normal">/{c.max}</span></th>)}
                  <th className="px-2 py-2 text-right font-semibold">Total /{max}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className="border-b border-gray-100 align-top">
                    <td className="py-2 pr-3">
                      <p className="font-medium text-gray-900">{r.name}</p>
                      <p className="text-xs text-gray-500">{r.registrationNumber}</p>
                      <input value={r.comment} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, comment: e.target.value } : x)))}
                        placeholder="Comment (optional)" className="mt-1 w-full rounded-lg border border-gray-200 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none" />
                    </td>
                    {info.rubric.map((c) => {
                      const v = r.scores[c.id] ?? '';
                      const wrong = v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > c.max);
                      return (
                        <td key={c.id} className="px-2 py-2">
                          <input inputMode="decimal" value={v} onChange={(e) => set(i, c.id, e.target.value)}
                            className={`w-20 rounded-lg border px-2 py-1.5 text-sm focus:outline-none ${wrong ? 'border-rose-400 bg-rose-50' : 'border-gray-200 focus:border-blue-500'}`} />
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right font-semibold text-gray-900">{total(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">
            {bad && <span className="mr-auto text-xs font-medium text-rose-600">A mark is outside its range.</span>}
            <button type="button" className={ghost} onClick={onClose}>Cancel</button>
            <button type="button" className={primary} disabled={busy || bad} onClick={save}>{busy && <FiLoader className="h-4 w-4 animate-spin" />} Save marks</button>
          </div>
        </>
      )}
    </Modal>
  );
}

function Notices({ data, boards, teamName, reload }: { data: BoardRound; boards: string[]; teamName: (id: string) => string; reload: () => void }) {
  const { round, myBoards, isAdmin, posts, teams } = data;
  const canPostTo = (isAdmin ? boards.filter((b) => b !== '—') : myBoards).sort();
  const [form, setForm] = useState({ board: canPostTo[0] || '', teamId: '', kind: 'MEETING', title: '', body: '', link: '', meetingAt: '' });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [attach, setAttach] = useState<File[]>([]);
  const [boardFilter, setBoardFilter] = useState(myBoards[0] || 'all');
  const boardTeams = teams.filter((t) => (t.board || '') === form.board);
  const submit = async () => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.post(`/projects/rounds/${round.id}/posts`, { ...form, teamId: form.teamId || null, meetingAt: form.kind === 'MEETING' && form.meetingAt ? new Date(form.meetingAt).toISOString() : null });
      if (attach.length && r.id) await uploadFiles(`/projects/posts/${r.id}/files`, attach);
      toast.success(r.message);
      setForm({ ...form, title: '', body: '', link: '', meetingAt: '' });
      setAttach([]);
      setOpen(false);
      reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not post'));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (p: BoardPost) => {
    if (!window.confirm(`Remove "${p.title}"? Students will no longer see it.`)) return;
    try {
      await apiClient.delete(`/projects/posts/${p.id}`);
      reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not remove'));
    }
  };
  const input = 'w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none';
  const shown = posts.filter((p) => boardFilter === 'all' || p.board === boardFilter);
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiBell className="h-4 w-4 text-amber-600" /> Notices &amp; meetings</h2>
          <p className="mt-1 text-sm text-gray-600">Post a meeting link or a notice to every team on your board, or to one team. Students see it as coming from the board — never your name.</p>
        </div>
        {canPostTo.length > 0 && !open && <button type="button" className={primary} onClick={() => setOpen(true)}><FiPlus className="h-4 w-4" /> New post</button>}
      </div>
      {!canPostTo.length && <p className="mt-3 text-sm text-amber-700">You are not on a board, so you cannot post. Ask the programme office to add you.</p>}
      {open && (
        <div className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-gray-600">Type
              <select className={`${input} mt-1`} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="MEETING">Meeting</option>
                <option value="NOTICE">Notice</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-gray-600">Board
              <select className={`${input} mt-1`} value={form.board} onChange={(e) => setForm({ ...form, board: e.target.value, teamId: '' })}>
                {canPostTo.map((b) => <option key={b} value={b}>Board {b}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-gray-600">Send to
              <select className={`${input} mt-1`} value={form.teamId} onChange={(e) => setForm({ ...form, teamId: e.target.value })}>
                <option value="">Every team on Board {form.board} ({boardTeams.length})</option>
                {boardTeams.map((t) => <option key={t.id} value={t.id}>{teamName(t.id)}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-xs font-semibold text-gray-600">Title
            <input className={`${input} mt-1`} value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={form.kind === 'MEETING' ? 'e.g. First review meeting' : 'e.g. Submit your synopsis by Friday'} />
          </label>
          {form.kind === 'MEETING' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-gray-600">Date and time
                <input type="datetime-local" className={`${input} mt-1`} value={form.meetingAt} onChange={(e) => setForm({ ...form, meetingAt: e.target.value })} />
              </label>
              <label className="text-xs font-semibold text-gray-600">Meeting link
                <input className={`${input} mt-1`} value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="https://meet.google.com/…" />
              </label>
            </div>
          )}
          {form.kind === 'NOTICE' && (
            <label className="block text-xs font-semibold text-gray-600">Link (optional)
              <input className={`${input} mt-1`} value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="https://…" />
            </label>
          )}
          <label className="block text-xs font-semibold text-gray-600">Details (optional)
            <textarea className={`${input} mt-1`} rows={3} value={form.body} maxLength={5000} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </label>
          <div className="text-xs font-semibold text-gray-600">
            Files for students (optional, up to 25 MB each)
            <input type="file" multiple accept={FILE_ACCEPT} className="mt-1 block w-full text-sm font-normal text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-blue-700"
              onChange={(e) => setAttach(Array.from(e.target.files || []))} />
            {attach.length > 0 && <p className="mt-1 font-normal text-gray-500">{attach.map((f) => f.name).join(', ')}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={ghost} onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className={primary} disabled={busy || !form.title.trim() || !form.board} onClick={submit}>{busy && <FiLoader className="h-4 w-4 animate-spin" />} Post</button>
          </div>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {['all', ...boards.filter((b) => b !== '—')].map((b) => (
          <button key={b} type="button" onClick={() => setBoardFilter(b)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${boardFilter === b ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>
            {b === 'all' ? `All (${posts.length})` : `Board ${b} (${posts.filter((p) => p.board === b).length})`}
          </button>
        ))}
      </div>
      {!shown.length ? <p className="mt-3 text-sm text-gray-500">Nothing posted yet.</p> : (
        <ul className="mt-3 space-y-3">
          {shown.map((p) => (
            <PostItem key={p.id} p={{ ...p, board: p.teamId ? `${p.board} · ${teamName(p.teamId)} only` : `${p.board} · every team`, teamId: null }}>
              {p.canDelete && <button type="button" aria-label="Remove" className="text-gray-400 hover:text-rose-600" onClick={() => remove(p)}><FiTrash2 className="h-4 w-4" /></button>}
            </PostItem>
          ))}
        </ul>
      )}
    </section>
  );
}

// Every project in the round. Faculty open one to read it in full and, for
// their board's projects or ones they proposed, add files.
function ProjectsList({ data, boards, onOpen }: { data: BoardRound; boards: string[]; onOpen: (id: string) => void }) {
  const { projects, teams, myBoards } = data;
  const [board, setBoard] = useState<string>('all');
  const [q, setQ] = useState('');
  const teamCount = (id: string) => teams.filter((t) => t.projectId === id).length;
  const term = q.trim().toLowerCase();
  const shown = projects
    .filter((p) => board === 'all' || (board === 'mine' ? p.proposedByMe || myBoards.includes(p.mentorBoard || '') : (p.mentorBoard || '—') === board))
    .filter((p) => !term || `${p.code} ${p.title} ${p.domain}`.toLowerCase().includes(term));
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">Projects</h2>
          <p className="mt-1 text-sm text-gray-600">Click a project to see it in full with its files. Faculty on a project&apos;s board can add files for its students.</p>
        </div>
        <div className="relative w-full sm:w-72">
          <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects"
            className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {['all', ...(myBoards.length || projects.some((p) => p.proposedByMe) ? ['mine'] : []), ...boards.filter((b) => b !== '—')].map((b) => (
          <button key={b} type="button" onClick={() => setBoard(b)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${board === b ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>
            {b === 'all' ? `All (${projects.length})` : b === 'mine' ? 'My board & mine' : `Board ${b}`}
          </button>
        ))}
      </div>
      <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
        {shown.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p.id)} className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left hover:bg-gray-50">
              <span className="rounded-full bg-gray-900 px-2 py-0.5 text-xs font-bold text-white">{p.code}</span>
              <span className="min-w-0 flex-1 text-sm font-semibold text-gray-900">{p.title}</span>
              {p.proposedByMe && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Proposed by you</span>}
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">Board {p.mentorBoard || '—'}</span>
              <span className="text-xs text-gray-500">{p.selectionMode === 'SELECTION' ? 'Selection list' : `${teamCount(p.id)} team${teamCount(p.id) === 1 ? '' : 's'}`}</span>
              <span className="inline-flex items-center gap-1 text-xs text-gray-500"><FiPaperclip className="h-3.5 w-3.5" /> {p.files || 0}</span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="px-4 py-3 text-sm text-gray-500">No project matches.</li>}
      </ul>
    </section>
  );
}
