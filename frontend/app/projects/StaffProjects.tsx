'use client';

// Staff side of project rounds: create a round for a session, load the
// projects, open it to students, watch the choices come in, close it, make
// teams, adjust them by hand and publish.

import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  FiPlus, FiLoader, FiUpload, FiEdit2, FiTrash2, FiDownload, FiPlay, FiLock, FiUnlock, FiSend,
  FiEyeOff, FiSearch, FiUsers, FiSettings, FiX, FiShuffle, FiChevronDown, FiChevronUp, FiStar, FiList, FiRepeat,
} from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import { SwapList } from './BoardView';
import {
  StaffRound, ManageData, StaffProject, Team, RoundStatus, Swap, Criterion,
  STATUS_LABEL, STATUS_TONE, ordinal, errorOf, fmtDateTime,
} from './types';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50';
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-700`;
const ghost = `${btn} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`;
const field = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-400 focus:outline-none';
const fieldAuto = 'w-auto max-w-xs rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-400 focus:outline-none';
const label = 'mb-1 block text-xs font-semibold text-gray-600';

type Session = { id: string; name: string; isActive: boolean };

export default function StaffProjects() {
  const [rounds, setRounds] = useState<StaffRound[] | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadRounds = useCallback(async (select?: string) => {
    try {
      const { data } = await apiClient.get('/projects/rounds');
      setRounds(data.rounds);
      setSessions(data.sessions);
      setActiveId((cur) => select || cur || data.rounds[0]?.id || null);
    } catch (e) {
      toast.error(errorOf(e, 'Could not load project rounds'));
      setRounds([]);
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadRounds(); }, [loadRounds]);

  if (!rounds) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
          <p className="mt-1 text-sm text-gray-500">List projects for a session, collect students&apos; three choices, then make teams.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {rounds.length > 0 && (
            <select className={fieldAuto} value={activeId || ''} onChange={(e) => setActiveId(e.target.value)}>
              {rounds.map((r) => <option key={r.id} value={r.id}>{r.title} — {r.sessionName}</option>)}
            </select>
          )}
          <button type="button" className={primary} onClick={() => setCreating(true)}><FiPlus className="h-4 w-4" /> New round</button>
        </div>
      </div>

      {!rounds.length && !creating && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
          <FiUsers className="mx-auto h-10 w-10 text-gray-300" />
          <p className="mt-3 font-semibold text-gray-900">No project rounds yet</p>
          <p className="mt-1 text-sm text-gray-500">Create one for a session, then import the projects.</p>
          <button type="button" className={`${primary} mt-4`} onClick={() => setCreating(true)}><FiPlus className="h-4 w-4" /> New round</button>
        </div>
      )}

      {creating && (
        <RoundForm sessions={sessions} onClose={() => setCreating(false)}
          onSaved={(r) => { setCreating(false); loadRounds(r.id); }} />
      )}

      {activeId && <RoundManager key={activeId} roundId={activeId} sessions={sessions}
        onRoundsChanged={(select) => loadRounds(select)} onDeleted={() => { setActiveId(null); loadRounds(); }} />}
    </div>
  );
}

function Spinner() {
  return <div className="flex justify-center py-20"><FiLoader className="h-6 w-6 animate-spin text-gray-400" /></div>;
}

// datetime-local wants local time without zone
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function RoundForm({ sessions, round, onClose, onSaved }: {
  sessions: Session[]; round?: StaffRound; onClose: () => void; onSaved: (r: StaffRound) => void;
}) {
  const [f, setF] = useState({
    academicSessionId: round?.academicSessionId || sessions.find((s) => s.isActive)?.id || sessions[0]?.id || '',
    title: round?.title || 'Winter Projects',
    instructions: round?.instructions || '',
    closesAt: toLocalInput(round?.closesAt || null),
    teamSize: String(round?.teamSize ?? 5),
    minTeamSize: String(round?.minTeamSize ?? 3),
    preferenceCount: String(round?.preferenceCount ?? 3),
    teamsPerProject: round?.teamsPerProject ? String(round.teamsPerProject) : '',
  });
  const [balance, setBalance] = useState(round ? round.balanceBoards !== false : true);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f, closesAt: f.closesAt ? new Date(f.closesAt).toISOString() : null, teamsPerProject: f.teamsPerProject || null, balanceBoards: balance };
      const { data } = round
        ? await apiClient.patch(`/projects/rounds/${round.id}`, body)
        : await apiClient.post('/projects/rounds', body);
      toast.success(round ? 'Saved' : 'Round created');
      onSaved(data.round);
    } catch (e) {
      toast.error(errorOf(e, 'Could not save'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-gray-900">{round ? 'Round settings' : 'New project round'}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><FiX className="h-5 w-5" /></button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {!round && (
          <div>
            <label className={label}>Session</label>
            <select className={field} value={f.academicSessionId} onChange={(e) => set('academicSessionId', e.target.value)}>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}{s.isActive ? '' : ' (inactive)'}</option>)}
            </select>
          </div>
        )}
        <div className={round ? 'sm:col-span-2' : ''}>
          <label className={label}>Title</label>
          <input className={field} value={f.title} onChange={(e) => set('title', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className={label}>Instructions for students (optional)</label>
          <textarea rows={3} className={field} value={f.instructions} onChange={(e) => set('instructions', e.target.value)}
            placeholder="e.g. Choose three projects. Teams of five will be finalised by the programme office." />
        </div>
        <div>
          <label className={label}>Choices close at (optional)</label>
          <input type="datetime-local" className={field} value={f.closesAt} onChange={(e) => set('closesAt', e.target.value)} />
        </div>
        <div>
          <label className={label}>Teams per project</label>
          <input inputMode="numeric" className={field} value={f.teamsPerProject} placeholder="Automatic"
            onChange={(e) => set('teamsPerProject', e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </div>
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <div>
            <label className={label}>Team size</label>
            <input inputMode="numeric" className={field} value={f.teamSize} onChange={(e) => set('teamSize', e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </div>
          <div>
            <label className={label}>Smallest team</label>
            <input inputMode="numeric" className={field} value={f.minTeamSize} onChange={(e) => set('minTeamSize', e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </div>
          <div>
            <label className={label}>Choices each</label>
            <input inputMode="numeric" className={field} value={f.preferenceCount} onChange={(e) => set('preferenceCount', e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm text-gray-700 sm:col-span-2">
          <input type="checkbox" className="mt-0.5 h-4 w-4" checked={balance} onChange={(e) => setBalance(e.target.checked)} />
          <span><b>Spread teams equally across mentor boards</b><br />
            <span className="text-xs text-gray-500">No board takes more than its share of teams. A few more students may get a lower choice.</span></span>
        </label>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={ghost} onClick={onClose}>Cancel</button>
        <button type="button" className={primary} disabled={busy} onClick={save}>{busy && <FiLoader className="h-4 w-4 animate-spin" />}{round ? 'Save' : 'Create round'}</button>
      </div>
    </section>
  );
}

type Tab = 'projects' | 'responses' | 'selections' | 'teams' | 'boards' | 'assess';

function RoundManager({ roundId, sessions, onRoundsChanged, onDeleted }: {
  roundId: string; sessions: Session[]; onRoundsChanged: (select?: string) => void; onDeleted: () => void;
}) {
  const [data, setData] = useState<ManageData | null>(null);
  const [tab, setTab] = useState<Tab>('projects');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: d } = await apiClient.get(`/projects/rounds/${roundId}/manage`);
      setData(d);
    } catch (e) {
      toast.error(errorOf(e, 'Could not load the round'));
    }
  }, [roundId]);
  // Fetch on mount; the state is set when the request answers.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  if (!data) return <Spinner />;
  const { round } = data;

  const setStatus = async (status: RoundStatus, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await apiClient.patch(`/projects/rounds/${round.id}`, { status });
      toast.success(STATUS_LABEL[status]);
      await load();
      onRoundsChanged(round.id);
      if (status === 'CLOSED') setTab('teams');
    } catch (e) {
      toast.error(errorOf(e, 'Could not change the status'));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete "${round.title}" and its projects? This cannot be undone.`)) return;
    try {
      await apiClient.delete(`/projects/rounds/${round.id}`);
      toast.success('Round deleted');
      onDeleted();
    } catch (e) {
      toast.error(errorOf(e, 'Could not delete'));
    }
  };

  const chosen = data.students.filter((s) => s.preferences.length > 0).length;
  const steps: RoundStatus[] = ['DRAFT', 'OPEN', 'CLOSED', 'PUBLISHED'];
  const at = steps.indexOf(round.status);

  return (
    <div className="space-y-5">
      {editing && (
        <RoundForm sessions={sessions} round={round} onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); load(); onRoundsChanged(round.id); }} />
      )}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{round.sessionName}</p>
            <h2 className="mt-1 text-xl font-bold text-gray-900">{round.title}</h2>
            <p className="mt-1 text-sm text-gray-500">
              Teams of {round.teamSize} (at least {round.minTeamSize}) · {round.preferenceCount} choices each
              {round.closesAt ? ` · closes ${fmtDateTime(round.closesAt)}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" className={ghost} onClick={() => setEditing(true)}><FiSettings className="h-4 w-4" /> Settings</button>
            {round.status === 'DRAFT' && <button type="button" className={ghost} onClick={remove} aria-label="Delete round"><FiTrash2 className="h-4 w-4" /></button>}
          </div>
        </div>

        {/* Stepper */}
        <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s} className={`rounded-xl px-3 py-2 text-xs font-semibold ${i === at ? STATUS_TONE[s] + ' ring-1 ring-current/20' : i < at ? 'bg-gray-50 text-gray-400' : 'bg-white text-gray-300 border border-dashed border-gray-200'}`}>
              <span className="mr-1.5">{i + 1}.</span>{STATUS_LABEL[s]}
            </li>
          ))}
        </ol>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {round.status === 'DRAFT' && (
            <button type="button" className={primary} disabled={busy || !data.projects.length}
              onClick={() => setStatus('OPEN', `Open "${round.title}" to the ${data.students.length} students of ${round.sessionName}? They will see the projects and can start choosing.`)}>
              <FiPlay className="h-4 w-4" /> Open to students
            </button>
          )}
          {round.status === 'OPEN' && (
            <button type="button" className={primary} disabled={busy}
              onClick={() => setStatus('CLOSED', `Close choices? ${chosen} of ${data.students.length} students have chosen. Students will no longer be able to change their choices or accept proposals.`)}>
              <FiLock className="h-4 w-4" /> Close choices
            </button>
          )}
          {round.status === 'CLOSED' && (
            <>
              <button type="button" className={primary} disabled={busy || !data.teams.length}
                onClick={() => setStatus('PUBLISHED', 'Publish the teams? Every student will see their team, project and teammates.')}>
                <FiSend className="h-4 w-4" /> Publish teams
              </button>
              <button type="button" className={ghost} disabled={busy} onClick={() => setStatus('OPEN', 'Reopen choices to students? Teams made so far stay as a draft until you match again.')}>
                <FiUnlock className="h-4 w-4" /> Reopen choices
              </button>
            </>
          )}
          {round.status === 'PUBLISHED' && (
            <button type="button" className={ghost} disabled={busy} onClick={() => setStatus('CLOSED', 'Hide the teams from students again so you can change them?')}>
              <FiEyeOff className="h-4 w-4" /> Unpublish
            </button>
          )}
          {round.status === 'DRAFT' && !data.projects.length && <span className="text-sm text-gray-500">Add projects first.</span>}
          {round.status === 'OPEN' && <span className="text-sm text-gray-500">{chosen} of {data.students.length} students have chosen at least one project.</span>}
        </div>
      </section>

      <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
        {([
          ['projects', `Projects (${data.projects.length})`],
          ['responses', `Choices (${chosen}/${data.students.length})`],
          ...(data.projects.some((p) => p.selectionMode === 'SELECTION') ? [['selections', `Selections (${data.selections.length})`]] : []),
          ['teams', `Teams (${data.teams.length})`],
          ['boards', 'Boards & swaps'],
          ['assess', 'Assessment'],
        ] as [Tab, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${tab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>{l}</button>
        ))}
      </div>

      {tab === 'projects' && <ProjectsTab data={data} reload={load} onCountChanged={() => onRoundsChanged(round.id)} />}
      {tab === 'responses' && <ResponsesTab data={data} />}
      {tab === 'selections' && <SelectionsTab data={data} reload={load} />}
      {tab === 'teams' && <TeamsTab data={data} reload={load} />}
      {tab === 'boards' && <BoardsTab data={data} reload={load} />}
      {tab === 'assess' && <AssessTab data={data} reload={load} />}
    </div>
  );
}

// ─────────────────────────── Projects tab ───────────────────────────

// Header names in the faculty submission form export → our fields.
const IMPORT_MAP: [keyof StaffProject, RegExp][] = [
  ['title', /project\s*title|^title$/i],
  ['domain', /^domain/i],
  ['problem', /problem/i],
  ['expectedOutput', /expected\s*output/i],
  ['industryPartner', /industry\s*partner/i],
  ['roles', /role/i],
  ['skills', /skill|speciali/i],
  ['notes', /comment|note/i],
  ['facultyName', /^name$|faculty\s*name/i],
  ['facultyEmail', /^e-?mail$|faculty\s*e-?mail/i],
  ['mentorBoard', /board/i],
];

function parseSheet(file: File): Promise<Record<string, string>[]> {
  return file.arrayBuffer().then((buf) => {
    const wb = XLSX.read(buf, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    return rows.map((row) => {
      const out: Record<string, string> = {};
      for (const [header, value] of Object.entries(row)) {
        const hit = IMPORT_MAP.find(([, re]) => re.test(header.trim()));
        if (hit && !out[hit[0]]) out[hit[0]] = String(value ?? '').trim();
      }
      return out;
    }).filter((r) => r.title);
  });
}

const EMPTY_PROJECT = { title: '', domain: '', problem: '', expectedOutput: '', industryPartner: '', roles: '', skills: '', notes: '', facultyName: '', facultyEmail: '', mentorBoard: '', maxTeams: '', highlightLabel: '', seats: '' };

function ProjectsTab({ data, reload, onCountChanged }: { data: ManageData; reload: () => Promise<void>; onCountChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const importFile = async (file: File) => {
    setBusy(true);
    try {
      const projects = await parseSheet(file);
      if (!projects.length) throw new Error('No rows with a "Project title" column were found');
      const { data: r } = await apiClient.post(`/projects/rounds/${data.round.id}/projects/import`, { projects });
      toast.success(`Added ${r.added} project${r.added === 1 ? '' : 's'}${r.skipped ? ` · ${r.skipped} already here` : ''}`);
      await reload();
      onCountChanged();
    } catch (e) {
      toast.error(errorOf(e, (e as Error).message || 'Could not import'));
    } finally {
      setBusy(false);
    }
  };
  const shown = data.projects.filter((p) => !q.trim() || `${p.code} ${p.title} ${p.domain} ${p.facultyName} ${p.mentorBoard}`.toLowerCase().includes(q.toLowerCase()));
  const boards = [...new Set(data.projects.map((p) => (p.mentorBoard || '').trim()).filter(Boolean))].sort();
  const [board, setBoard] = useState('');
  const setBoardMode = async (selectionMode: 'TEAM' | 'SELECTION') => {
    if (!board) return;
    setBusy(true);
    try {
      const { data: r } = await apiClient.post(`/projects/rounds/${data.round.id}/projects/mode`, { board, selectionMode });
      toast.success(`${r.changed} project${r.changed === 1 ? '' : 's'} on board ${board} ${selectionMode === 'SELECTION' ? 'now filled by selection' : 'now use teams'}`);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change'));
    } finally {
      setBusy(false);
    }
  };
  const boardSummary = boards.map((b) => {
    const list = data.projects.filter((p) => (p.mentorBoard || '').trim() === b);
    const sel = list.filter((p) => p.selectionMode === 'SELECTION').length;
    return { b, n: list.length, sel };
  });
  return (
    <section className="space-y-4">
      {boards.length > 0 && (
        <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4">
          <p className="text-sm font-semibold text-gray-900">How students are placed, by mentor board</p>
          <p className="mt-0.5 text-xs text-gray-600">
            <b>Teams</b>: matched automatically from choices. <b>Selection</b>: no teams — you pick students from the applicants on merit; anyone not picked is put in a team.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {boardSummary.map(({ b, n, sel }) => (
              <span key={b} className={`rounded-full px-3 py-1 text-xs font-semibold ${sel === n ? 'bg-violet-600 text-white' : sel ? 'bg-violet-100 text-violet-800' : 'bg-white text-gray-700 border border-gray-200'}`}>
                Board {b}: {sel === n ? 'selection' : sel ? `${sel} of ${n} by selection` : 'teams'} · {n}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className={fieldAuto} value={board} onChange={(e) => setBoard(e.target.value)}>
              <option value="">Choose a board…</option>
              {boards.map((b) => <option key={b} value={b}>Board {b}</option>)}
            </select>
            <button type="button" className={ghost} disabled={!board || busy} onClick={() => setBoardMode('SELECTION')}>Fill by selection</button>
            <button type="button" className={ghost} disabled={!board || busy} onClick={() => setBoardMode('TEAM')}>Use teams</button>
            <span className="text-xs text-gray-500">or set it per project with Edit.</span>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, domain, faculty, board" className={`${field} pl-9`} />
        </div>
        <label className={`${ghost} cursor-pointer`}>
          {busy ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiUpload className="h-4 w-4" />} Import CSV / Excel
          <input type="file" accept=".csv,.xlsx,.xls" className="hidden" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importFile(f); }} />
        </label>
        <button type="button" className={primary} onClick={() => setAdding(true)}><FiPlus className="h-4 w-4" /> Add project</button>
      </div>
      <p className="text-xs text-gray-500">
        Faculty name, email and mentor board are shown to staff only — students see the project brief.
        Importing the faculty submission sheet again skips projects already here. Sentences naming the faculty member are dropped from imported comments.
      </p>
      {adding && <ProjectEditor roundId={data.round.id} onClose={() => setAdding(false)} onSaved={async () => { setAdding(false); await reload(); onCountChanged(); }} />}
      <div className="space-y-2">
        {shown.map((p) => <ProjectRow key={p.id} project={p} roundId={data.round.id} reload={reload} onCountChanged={onCountChanged} />)}
        {!data.projects.length && <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">No projects yet. Import the faculty submission sheet or add one.</p>}
      </div>
    </section>
  );
}

function ProjectRow({ project: p, roundId, reload, onCountChanged }: { project: StaffProject; roundId: string; reload: () => Promise<void>; onCountChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(false);
  const remove = async () => {
    if (!window.confirm(`Remove ${p.code} "${p.title}"?`)) return;
    try {
      await apiClient.delete(`/projects/items/${p.id}`);
      toast.success('Removed');
      await reload();
      onCountChanged();
    } catch (e) {
      toast.error(errorOf(e, 'Could not remove'));
    }
  };
  const toggleHighlight = async () => {
    try {
      await apiClient.patch(`/projects/items/${p.id}`, { highlighted: !p.highlighted });
      toast.success(p.highlighted ? 'No longer highlighted' : 'Highlighted for students');
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change the highlight'));
    }
  };
  const toggleMode = async () => {
    const toList = p.selectionMode !== 'SELECTION';
    if (toList && !window.confirm(`Fill ${p.code} by selection (a list, no teams)? Team proposals on it are withdrawn; students who chose it become applicants you pick from on the Selections tab.`)) return;
    try {
      await apiClient.patch(`/projects/items/${p.id}`, { selectionMode: toList ? 'SELECTION' : 'TEAM' });
      toast.success(toList ? `${p.code} is now filled by selection` : `${p.code} now uses teams`);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change it'));
    }
  };
  if (edit) return <ProjectEditor roundId={roundId} project={p} onClose={() => setEdit(false)} onSaved={async () => { setEdit(false); await reload(); }} />;
  return (
    <div className={`rounded-xl border bg-white ${p.highlighted ? 'border-amber-300 ring-1 ring-amber-100' : p.selectionMode === 'SELECTION' ? 'border-violet-200' : 'border-gray-200'}`}>
      <div className="flex items-start gap-3 p-4">
        <span className="mt-0.5 rounded-md bg-gray-900 px-1.5 py-0.5 text-[11px] font-bold text-white">{p.code}</span>
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <p className="font-semibold text-gray-900">{p.title}</p>
          <p className="mt-0.5 text-xs text-gray-500">
            {[p.selectionMode === 'SELECTION' && `Selection${p.seats ? ` · ${p.seats} seats` : ''}`, p.highlighted && `★ ${p.highlightLabel || 'Highlighted'}`, p.domain, p.facultyName, p.mentorBoard && `Board ${p.mentorBoard}`, p.maxTeams && `max ${p.maxTeams} teams`].filter(Boolean).join(' · ')}
          </p>
        </button>
        <div className="hidden flex-none gap-1 text-center sm:flex" title="Students who chose it 1st / 2nd / 3rd">
          {[1, 2, 3].map((r) => (
            <span key={r} className="w-10 rounded-lg bg-gray-50 py-1">
              <span className="block text-sm font-bold text-gray-900">{p.demand[r as 1 | 2 | 3]}</span>
              <span className="block text-[10px] text-gray-400">{ordinal(r)}</span>
            </span>
          ))}
        </div>
        <div className="flex flex-none gap-1">
          <button type="button" aria-label={p.highlighted ? 'Remove highlight' : 'Highlight for students'} title={p.highlighted ? 'Remove highlight' : 'Highlight for students'}
            onClick={toggleHighlight} className={`rounded-lg p-2 hover:bg-amber-50 ${p.highlighted ? 'text-amber-500' : 'text-gray-400'}`}>
            <FiStar className={`h-4 w-4 ${p.highlighted ? 'fill-current' : ''}`} />
          </button>
          <button type="button" onClick={toggleMode}
            title={p.selectionMode === 'SELECTION' ? 'Filled by selection (list). Click to use teams instead' : 'Uses teams. Click to fill by selection (list, no teams)'}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${p.selectionMode === 'SELECTION' ? 'bg-violet-600 text-white hover:bg-violet-700' : 'text-gray-500 hover:bg-violet-50 hover:text-violet-700'}`}>
            {p.selectionMode === 'SELECTION' ? <><FiList className="h-3.5 w-3.5" /> List</> : <><FiUsers className="h-3.5 w-3.5" /> Teams</>}
          </button>
          <button type="button" aria-label="Edit" onClick={() => setEdit(true)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><FiEdit2 className="h-4 w-4" /></button>
          <button type="button" aria-label="Remove" onClick={remove} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><FiTrash2 className="h-4 w-4" /></button>
          <button type="button" aria-label="Details" onClick={() => setOpen(!open)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">{open ? <FiChevronUp /> : <FiChevronDown />}</button>
        </div>
      </div>
      {open && (
        <dl className="grid gap-3 border-t border-gray-100 p-4 text-sm sm:grid-cols-2">
          {([['Problem statement', p.problem], ['Expected output', p.expectedOutput], ['Skills', p.skills], ['Roles', p.roles], ['Industry partner', p.industryPartner], ['Notes (shown to students)', p.notes], ['Faculty email', p.facultyEmail]] as [string, string | null][])
            .filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt className="text-xs font-semibold text-gray-400">{k}</dt><dd className="mt-0.5 whitespace-pre-line text-gray-700">{v}</dd></div>
            ))}
        </dl>
      )}
    </div>
  );
}

function ProjectEditor({ roundId, project, onClose, onSaved }: { roundId: string; project?: StaffProject; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Record<string, string>>(() => {
    if (!project) return { ...EMPTY_PROJECT };
    const out: Record<string, string> = {};
    for (const k of Object.keys(EMPTY_PROJECT)) out[k] = String((project as unknown as Record<string, unknown>)[k] ?? '');
    return out;
  });
  const [highlighted, setHighlighted] = useState(!!project?.highlighted);
  const [mode, setMode] = useState<'TEAM' | 'SELECTION'>(project?.selectionMode || 'TEAM');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      if (project) await apiClient.patch(`/projects/items/${project.id}`, { ...f, highlighted, selectionMode: mode, code: project.code });
      else await apiClient.post(`/projects/rounds/${roundId}/projects`, { ...f, highlighted, selectionMode: mode });
      toast.success('Saved');
      onSaved();
    } catch (e) {
      toast.error(errorOf(e, 'Could not save'));
    } finally {
      setBusy(false);
    }
  };
  const input = (k: string, l: string, area = false, span = false) => (
    <div className={span ? 'sm:col-span-2' : ''}>
      <label className={label}>{l}</label>
      {area
        ? <textarea rows={4} className={field} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        : <input className={field} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
    </div>
  );
  return (
    <div className="rounded-2xl border border-blue-200 bg-white p-5">
      <h3 className="font-bold text-gray-900">{project ? `Edit ${project.code}` : 'New project'}</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {input('title', 'Title', false, true)}
        {input('domain', 'Domain (separate several with ;)')}
        <div>
          <label className={label}>How students are placed</label>
          <select className={field} value={mode} onChange={(e) => setMode(e.target.value as 'TEAM' | 'SELECTION')}>
            <option value="TEAM">Teams — matched from choices</option>
            <option value="SELECTION">Selection — staff pick on merit (no teams)</option>
          </select>
        </div>
        {mode === 'TEAM' ? (
          <div>
            <label className={label}>Most teams on this project</label>
            <input inputMode="numeric" className={field} value={f.maxTeams} placeholder="Round default"
              onChange={(e) => setF({ ...f, maxTeams: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
          </div>
        ) : (
          <div>
            <label className={label}>Seats (how many students)</label>
            <input inputMode="numeric" className={field} value={f.seats} placeholder="No limit"
              onChange={(e) => setF({ ...f, seats: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
          </div>
        )}
        {input('problem', 'Problem statement and objectives', true, true)}
        {input('expectedOutput', 'Expected output', true)}
        {input('skills', 'Skills / specialisations', true)}
        {input('roles', 'Role of each member', true)}
        {input('notes', 'Notes for students', true)}
        {input('industryPartner', 'Industry partner')}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 sm:col-span-2">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-800">
            <input type="checkbox" checked={highlighted} onChange={(e) => setHighlighted(e.target.checked)} className="h-4 w-4 accent-amber-500" />
            <FiStar className="h-4 w-4 text-amber-500" /> Highlight for students
          </label>
          <input className={`${field} max-w-xs`} value={f.highlightLabel} disabled={!highlighted} maxLength={60}
            placeholder="Badge text, e.g. Industry partner (optional)"
            onChange={(e) => setF({ ...f, highlightLabel: e.target.value })} />
          <span className="text-xs text-gray-500">Highlighted projects get a badge and are listed first.</span>
        </div>
        <div className="rounded-xl bg-gray-50 p-3 sm:col-span-2">
          <p className="mb-2 text-xs font-semibold text-gray-500">Staff only — never shown to students</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {input('facultyName', 'Faculty name')}
            {input('facultyEmail', 'Faculty email')}
            {input('mentorBoard', 'Mentor board')}
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={ghost} onClick={onClose}>Cancel</button>
        <button type="button" className={primary} disabled={busy || !f.title.trim()} onClick={save}>{busy && <FiLoader className="h-4 w-4 animate-spin" />} Save</button>
      </div>
    </div>
  );
}

// ─────────────────────────── Choices tab ───────────────────────────

function Stat({ value, label: l, tone = 'text-gray-900' }: { value: number | string; label: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      <p className="text-xs text-gray-500">{l}</p>
    </div>
  );
}

function ResponsesTab({ data }: { data: ManageData }) {
  const [filter, setFilter] = useState<'all' | 'done' | 'partial' | 'none'>('all');
  const [q, setQ] = useState('');
  const need = data.round.preferenceCount;
  const code = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const done = data.students.filter((s) => s.preferences.length >= need).length;
  const none = data.students.filter((s) => !s.preferences.length).length;
  const partial = data.students.length - done - none;
  const accepted = data.proposals.reduce((n, p) => n + p.members.filter((m) => m.status === 'ACCEPTED').length, 0);
  const shown = data.students.filter((s) => {
    const n = s.preferences.length;
    if (filter === 'done' && n < need) return false;
    if (filter === 'partial' && (n === 0 || n >= need)) return false;
    if (filter === 'none' && n > 0) return false;
    return !q.trim() || `${s.name} ${s.registrationNumber} ${s.section}`.toLowerCase().includes(q.toLowerCase());
  });
  const exportSheet = () => {
    const rows = data.students.map((s) => {
      const row: Record<string, string> = { Name: s.name, 'Registration no': s.registrationNumber, Section: s.section, Email: s.email };
      for (let i = 0; i < need; i += 1) {
        const pref = s.preferences.find((p) => p.rank === i + 1);
        const p = pref && code.get(pref.projectId);
        row[`Choice ${i + 1}`] = p ? `${p.code} ${p.title}` : '';
        row[`Choice ${i + 1} via team`] = pref?.proposalId ? 'Yes' : '';
      }
      return row;
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Choices');
    XLSX.writeFile(wb, `${data.round.title} - choices.xlsx`);
  };
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat value={data.students.length} label="Students" />
        <Stat value={done} label={`Chose all ${need}`} tone="text-emerald-600" />
        <Stat value={partial} label="Chose some" tone="text-amber-600" />
        <Stat value={none} label="Chose nothing" tone="text-rose-600" />
        <Stat value={data.proposals.length} label={`Team proposals · ${accepted} accepted`} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'done', 'partial', 'none'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === k ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>
            {{ all: 'All', done: 'Complete', partial: 'Partial', none: 'Not responded' }[k]}
          </button>
        ))}
        <div className="relative ml-auto min-w-[200px]">
          <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students" className={`${field} pl-9`} />
        </div>
        <button type="button" className={ghost} onClick={exportSheet}><FiDownload className="h-4 w-4" /> Excel</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
            <tr>
              <th className="px-4 py-2.5">Student</th>
              <th className="px-4 py-2.5">Section</th>
              {Array.from({ length: need }).map((_, i) => <th key={i} className="px-4 py-2.5">{ordinal(i + 1)} choice</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {shown.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2.5"><p className="font-medium text-gray-900">{s.name}</p><p className="text-xs text-gray-500">{s.registrationNumber}</p></td>
                <td className="px-4 py-2.5 text-gray-600">{s.section}</td>
                {Array.from({ length: need }).map((_, i) => {
                  const pref = s.preferences.find((p) => p.rank === i + 1);
                  const p = pref && code.get(pref.projectId);
                  return (
                    <td key={i} className="px-4 py-2.5">
                      {p ? (
                        <span className="inline-flex items-center gap-1" title={p.title}>
                          <span className="font-semibold text-gray-900">{p.code}</span>
                          {pref?.proposalId && <FiUsers className="h-3.5 w-3.5 text-blue-500" aria-label="via a team proposal" />}
                        </span>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="p-6 text-center text-sm text-gray-400">No students</p>}
      </div>
      <p className="text-xs text-gray-400"><FiUsers className="inline h-3 w-3 text-blue-500" /> = the choice came from a team proposal.</p>
    </section>
  );
}

// ─────────────────────────── Selections tab ───────────────────────────

// Projects filled by merit: staff pick students from the applicants (or
// anyone in the session). No teams — just a list per project.
function SelectionsTab({ data, reload }: { data: ManageData; reload: () => Promise<void> }) {
  const { round } = data;
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<{ userId: string; projectId: string } | null>(null);
  const editable = round.status === 'OPEN' || round.status === 'CLOSED';
  const selProjects = data.projects.filter((p) => p.selectionMode === 'SELECTION');
  const selectedFor = useMemo(() => new Map(data.selections.map((x) => [x.userId, x.projectId])), [data.selections]);
  const code = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);

  const select = async (projectId: string, userId: string) => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.post(`/projects/rounds/${round.id}/selections`, { projectId, userId });
      toast.success(r.message);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not select'));
    } finally {
      setBusy(false);
    }
  };
  const unselect = async (userId: string, teamId: string | null) => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.post(`/projects/rounds/${round.id}/selections/remove`, { userId, teamId });
      toast.success(r.message);
      setRemoving(null);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not remove'));
    } finally {
      setBusy(false);
    }
  };
  const reject = async (projectId: string, userId: string, undo = false) => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.post(`/projects/rounds/${round.id}/rejections`, { projectId, userId, undo });
      toast.success(r.message);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change it'));
    } finally {
      setBusy(false);
    }
  };
  // One row per student per selection project: selected, rejected or still
  // pending, plus anyone selected who did not apply.
  const exportExcel = () => {
    const rejected = new Set(data.rejections.map((x) => `${x.projectId}:${x.userId}`));
    const rows: Record<string, string>[] = [];
    const order = { Selected: 0, Pending: 1, Rejected: 2 } as const;
    for (const p of selProjects) {
      const ids = new Set([
        ...data.students.filter((s) => s.preferences.some((x) => x.projectId === p.id)).map((s) => s.id),
        ...data.selections.filter((x) => x.projectId === p.id).map((x) => x.userId),
      ]);
      const list = [...ids].map((id) => {
        const s = data.people[id];
        const pref = data.students.find((st) => st.id === id)?.preferences.find((x) => x.projectId === p.id);
        const status: keyof typeof order = selectedFor.get(id) === p.id ? 'Selected' : rejected.has(`${p.id}:${id}`) ? 'Rejected' : 'Pending';
        const other = selectedFor.get(id) && selectedFor.get(id) !== p.id ? code.get(selectedFor.get(id)!)?.code || '' : '';
        return { status, rank: pref?.rank ?? 99, row: {
          'Project code': p.code || '', Project: p.title, Faculty: p.facultyName || '', 'Mentor board': p.mentorBoard || '',
          Status: status, Student: s?.name || '', 'Registration no': s?.registrationNumber || '', Section: s?.section || '', Email: s?.email || '',
          Applied: pref ? `${ordinal(pref.rank)} choice` : 'Did not apply', 'Selected for another project': other,
        } };
      }).sort((a, b) => order[a.status] - order[b.status] || a.rank - b.rank || a.row.Student.localeCompare(b.row.Student));
      rows.push(...list.map((x) => x.row));
    }
    if (!rows.length) return toast.error('Nothing to export yet');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'All');
    for (const st of ['Selected', 'Rejected', 'Pending'] as const) {
      const part = rows.filter((r) => r.Status === st);
      if (part.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(part), st);
    }
    XLSX.writeFile(wb, `${round.title} - selections.xlsx`);
  };
  // Before teams exist a removed student simply joins the matching later;
  // after, they must be put into a team.
  const askRemove = (userId: string, projectId: string) => {
    if (data.teams.length) setRemoving({ userId, projectId });
    else unselect(userId, null);
  };

  return (
    <section className="space-y-4">
      <div className="flex justify-end">
        <button type="button" className={ghost} onClick={exportExcel}><FiDownload className="h-4 w-4" /> Export Excel</button>
      </div>
      <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900">
        Pick students for each project on merit, or reject them. Rejections are for your records only; students are not told. Selected students are left out of team matching; applicants you do not pick are put in teams
        using their other choices{data.teams.length ? '' : ' when you make teams'}.
        {!editable && ' Unpublish to change selections.'}
      </p>
      {selProjects.map((p) => (
        <SelectionProject key={p.id} project={p} data={data} busy={busy || !editable} selectedFor={selectedFor} code={code}
          onSelect={(userId) => select(p.id, userId)} onRemove={(userId) => askRemove(userId, p.id)}
          onReject={(userId, undo) => reject(p.id, userId, undo)} />
      ))}
      {removing && (
        <RemoveDialog data={data} userId={removing.userId} busy={busy}
          onCancel={() => setRemoving(null)} onConfirm={(teamId) => unselect(removing.userId, teamId)} />
      )}
    </section>
  );
}

function SelectionProject({ project: p, data, busy, selectedFor, code, onSelect, onRemove, onReject }: {
  project: StaffProject; data: ManageData; busy: boolean; selectedFor: Map<string, string>; code: Map<string, StaffProject>;
  onSelect: (userId: string) => void; onRemove: (userId: string) => void; onReject: (userId: string, undo?: boolean) => void;
}) {
  const [open, setOpen] = useState(true);
  const [showRejected, setShowRejected] = useState(false);
  const [q, setQ] = useState('');
  const chosen = data.selections.filter((x) => x.projectId === p.id).map((x) => x.userId);
  const rejectedIds = new Set(data.rejections.filter((x) => x.projectId === p.id).map((x) => x.userId));
  const allApplicants = data.students
    .map((s) => ({ s, pref: s.preferences.find((x) => x.projectId === p.id) }))
    .filter(({ s, pref }) => pref && !chosen.includes(s.id))
    .sort((a, b) => (a.pref!.rank - b.pref!.rank) || a.s.name.localeCompare(b.s.name));
  const applicants = allApplicants.filter(({ s }) => !rejectedIds.has(s.id));
  const rejected = allApplicants.filter(({ s }) => rejectedIds.has(s.id));
  const full = !!p.seats && chosen.length >= p.seats;
  const others = q.trim().length >= 2
    ? data.students.filter((s) => !chosen.includes(s.id) && !s.preferences.some((x) => x.projectId === p.id)
      && `${s.name} ${s.registrationNumber}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8)
    : [];
  const who = (id: string) => data.people[id];
  return (
    <div className="rounded-2xl border border-violet-200 bg-white">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 p-4 text-left">
        <span className="mt-0.5 rounded-md bg-violet-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{p.code}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-gray-900">{p.title}</span>
          <span className="block text-xs text-gray-500">{[p.facultyName, p.mentorBoard && `Board ${p.mentorBoard}`].filter(Boolean).join(' · ')}</span>
        </span>
        <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-bold ${full ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-700'}`}>
          {chosen.length}{p.seats ? ` / ${p.seats}` : ''} selected{rejected.length ? ` · ${rejected.length} rejected` : ''} · {allApplicants.length + chosen.filter((id) => data.students.find((s) => s.id === id)?.preferences.some((x) => x.projectId === p.id)).length} applied
        </span>
        {open ? <FiChevronUp className="mt-1 flex-none text-gray-400" /> : <FiChevronDown className="mt-1 flex-none text-gray-400" />}
      </button>
      {open && (
        <div className="grid gap-4 border-t border-gray-100 p-4 lg:grid-cols-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Selected</h4>
            <ul className="mt-2 space-y-1.5">
              {chosen.map((id) => (
                <li key={id} className="flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate"><b className="font-medium text-gray-900">{who(id)?.name}</b>
                    <span className="ml-1.5 text-xs text-gray-500">{who(id)?.registrationNumber}{who(id)?.section ? ` · ${who(id)?.section}` : ''}</span></span>
                  <button type="button" disabled={busy} onClick={() => onRemove(id)} className="flex-none rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40">Remove</button>
                </li>
              ))}
              {!chosen.length && <li className="text-sm text-gray-400">Nobody selected yet</li>}
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Applicants{applicants.length ? ` (${applicants.length})` : ''}</h4>
            <ul className="mt-2 max-h-80 space-y-1.5 overflow-y-auto">
              {applicants.map(({ s, pref }) => {
                const elsewhere = selectedFor.get(s.id);
                return (
                  <li key={s.id} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate"><b className="font-medium text-gray-900">{s.name}</b>
                      <span className="ml-1.5 text-xs text-gray-500">{s.registrationNumber}{s.section ? ` · ${s.section}` : ''}</span></span>
                    <span className="flex-none rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">{ordinal(pref!.rank)}</span>
                    {elsewhere && <span className="flex-none text-[11px] text-amber-600">on {code.get(elsewhere)?.code}</span>}
                    <button type="button" disabled={busy} onClick={() => onReject(s.id)}
                      className="flex-none rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40">Reject</button>
                    <button type="button" disabled={busy || full} onClick={() => onSelect(s.id)}
                      className="flex-none rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-40">Select</button>
                  </li>
                );
              })}
              {!applicants.length && <li className="text-sm text-gray-400">{rejected.length ? 'No applicants left to decide on' : 'No other applicants'}</li>}
            </ul>
            {rejected.length > 0 && (
              <div className="mt-3">
                <button type="button" onClick={() => setShowRejected(!showRejected)} className="flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-700">
                  {showRejected ? <FiChevronUp /> : <FiChevronDown />} Rejected ({rejected.length})
                </button>
                {showRejected && (
                  <ul className="mt-1.5 space-y-1.5">
                    {rejected.map(({ s, pref }) => (
                      <li key={s.id} className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-sm text-gray-500">
                        <span className="min-w-0 flex-1 truncate line-through decoration-gray-300">{s.name}
                          <span className="ml-1.5 text-xs no-underline">{s.registrationNumber}</span></span>
                        <span className="flex-none text-[11px]">{ordinal(pref!.rank)}</span>
                        <button type="button" disabled={busy} onClick={() => onReject(s.id, true)}
                          className="flex-none rounded-lg px-2 py-0.5 text-xs font-semibold text-gray-600 hover:bg-gray-200 disabled:opacity-40">Undo</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="relative mt-3">
              <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a student who did not apply" className={`${field} pl-9`} disabled={busy || full} />
            </div>
            {others.length > 0 && (
              <ul className="mt-1.5 space-y-1">
                {others.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 px-1 text-sm">
                    <span className="min-w-0 flex-1 truncate">{s.name} <span className="text-xs text-gray-500">{s.registrationNumber}</span></span>
                    {selectedFor.get(s.id) && <span className="text-[11px] text-amber-600">on {code.get(selectedFor.get(s.id)!)?.code}</span>}
                    <button type="button" disabled={busy || full} onClick={() => { onSelect(s.id); setQ(''); }}
                      className="rounded-lg border border-violet-200 px-2 py-0.5 text-xs font-semibold text-violet-700 hover:bg-violet-50">Select</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Teams already exist, so a student taken off a selection list goes into a
// team: one staff choose, or the best team with room.
function RemoveDialog({ data, userId, busy, onCancel, onConfirm }: {
  data: ManageData; userId: string; busy: boolean; onCancel: () => void; onConfirm: (teamId: string) => void;
}) {
  const [teamId, setTeamId] = useState('auto');
  const s = data.people[userId];
  const projectById = new Map(data.projects.map((p) => [p.id, p]));
  const prefs = data.students.find((x) => x.id === userId)?.preferences || [];
  const options = data.teams
    .map((t) => {
      const pref = prefs.find((p) => p.projectId === t.projectId);
      return { t, pref, full: t.members.length >= data.round.teamSize };
    })
    .sort((a, b) => (a.pref ? a.pref.rank : 9) - (b.pref ? b.pref.rank : 9) || a.t.number - b.t.number);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-gray-900">Put {s?.name || 'this student'} in a team</h3>
        <p className="mt-1 text-sm text-gray-500">Teams have already been made, so they need a team when they come off the list.</p>
        <label className={`${label} mt-4`}>Team</label>
        <select className={field} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
          <option value="auto">Automatic — a team on one of their choices, else the emptiest team</option>
          {options.map(({ t, pref, full }) => (
            <option key={t.id} value={t.id}>
              Team {t.number} · {projectById.get(t.projectId)?.code} ({t.members.length}/{data.round.teamSize}){pref ? ` · their ${ordinal(pref.rank)} choice` : ''}{full ? ' · full' : ''}
            </option>
          ))}
        </select>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={ghost} onClick={onCancel}>Cancel</button>
          <button type="button" className={primary} disabled={busy} onClick={() => onConfirm(teamId)}>
            {busy && <FiLoader className="h-4 w-4 animate-spin" />} Remove and place
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────── Teams tab ───────────────────────────

const RANK_TONE: Record<string, string> = {
  1: 'bg-emerald-50 text-emerald-700',
  2: 'bg-sky-50 text-sky-700',
  3: 'bg-indigo-50 text-indigo-700',
  0: 'bg-gray-100 text-gray-600',
};

type BoardPlan = { before: Record<string, number>; after: Record<string, number>; moves: { projectId: string; code: string; teams: number; from: string; to: string }[] };

function TeamsTab({ data, reload }: { data: ManageData; reload: () => Promise<void> }) {
  const { round } = data;
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const projectById = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const responded = useMemo(() => new Set(data.students.filter((s) => s.preferences.length).map((s) => s.id)), [data.students]);
  const placed = new Set(data.teams.flatMap((t) => t.members.map((m) => m.userId)));
  const selected = new Set(data.selections.map((x) => x.userId));
  const unplaced = data.students.filter((s) => !placed.has(s.id) && !selected.has(s.id));
  const teamProjects = data.projects.filter((p) => p.selectionMode !== 'SELECTION');
  // Staff can still change teams after publishing; only re-matching is off.
  const editable = round.status === 'CLOSED' || round.status === 'PUBLISHED';
  const published = round.status === 'PUBLISHED';
  const summary = round.matchSummary;
  // Teams per mentor board, as they stand now (after any hand edits).
  const byBoard = new Map<string, number>();
  for (const t of data.teams) {
    const b = (projectById.get(t.projectId)?.mentorBoard || '').trim() || '—';
    byBoard.set(b, (byBoard.get(b) || 0) + 1);
  }

  const [plan, setPlan] = useState<BoardPlan | null>(null);
  const evenBoards = async (apply: boolean) => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.post(`/projects/rounds/${round.id}/boards/even`, { apply });
      if (apply) {
        toast.success(`Moved ${r.moves.length} project${r.moves.length === 1 ? '' : 's'} to other boards`);
        setPlan(null);
        await reload();
      } else if (!r.moves.length) toast.success('Boards are already as even as they can get');
      else setPlan(r);
    } catch (e) {
      toast.error(errorOf(e, 'Could not even out the boards'));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (data.teams.length && !window.confirm('Make the teams again? Any changes you made by hand will be replaced.')) return;
    setBusy(true);
    try {
      await apiClient.post(`/projects/rounds/${round.id}/match`);
      toast.success('Teams made');
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not make teams'));
    } finally {
      setBusy(false);
    }
  };
  const move = async (userId: string, teamId: string | null) => {
    setBusy(true);
    try {
      await apiClient.post(`/projects/rounds/${round.id}/move`, { userId, teamId });
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not move'));
    } finally {
      setBusy(false);
    }
  };
  const newTeam = async (projectId: string) => {
    if (!projectId) return;
    setBusy(true);
    try {
      await apiClient.post(`/projects/rounds/${round.id}/teams`, { projectId });
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not add a team'));
    } finally {
      setBusy(false);
    }
  };
  const changeProject = async (team: Team, projectId: string) => {
    setBusy(true);
    try {
      await apiClient.patch(`/projects/teams/${team.id}`, { projectId });
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change the project'));
    } finally {
      setBusy(false);
    }
  };
  const allBoards = [...new Set(data.projects.map((x) => (x.mentorBoard || '').trim()).filter(Boolean))].sort();
  const changeBoard = async (team: Team, board: string) => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.patch(`/projects/teams/${team.id}/board`, { board });
      toast.success(r.message);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not change the board'));
    } finally {
      setBusy(false);
    }
  };
  const dropTeam = async (team: Team) => {
    setBusy(true);
    try {
      await apiClient.delete(`/projects/teams/${team.id}`);
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not remove the team'));
    } finally {
      setBusy(false);
    }
  };
  // One sheet with every student, then one sheet per board.
  const exportByBoard = () => {
    type Row = { 'Student name': string; 'Student ID': string; 'Team ID': string; 'Project title': string; Board: string };
    const rows: Row[] = data.teams.flatMap((t) => {
      const p = projectById.get(t.projectId);
      const board = (t.board || p?.mentorBoard || '').trim() || 'No board';
      return t.members.map((m) => ({
        'Student name': data.people[m.userId]?.name || '',
        'Student ID': data.people[m.userId]?.registrationNumber || '',
        'Team ID': `Team ${t.number}`,
        'Project title': p ? `${p.code ? `${p.code} · ` : ''}${p.title}` : '',
        Board: board,
      }));
    });
    const selected: Row[] = data.selections.map((x) => {
      const p = projectById.get(x.projectId);
      return {
        'Student name': data.people[x.userId]?.name || '',
        'Student ID': data.people[x.userId]?.registrationNumber || '',
        'Team ID': 'Selected (no team)',
        'Project title': p ? `${p.code ? `${p.code} · ` : ''}${p.title}` : '',
        Board: (p?.mentorBoard || '').trim() || 'No board',
      };
    });
    const sortRows = (list: Row[]) => [...list].sort((a, b) => a.Board.localeCompare(b.Board)
      || (parseInt(a['Team ID'].replace(/\D/g, ''), 10) || 1e9) - (parseInt(b['Team ID'].replace(/\D/g, ''), 10) || 1e9)
      || a['Student name'].localeCompare(b['Student name']));
    const all = sortRows([...rows, ...selected]);
    const widths = [{ wch: 28 }, { wch: 16 }, { wch: 18 }, { wch: 60 }, { wch: 10 }];
    const sheet = (list: Row[]) => { const ws = XLSX.utils.json_to_sheet(list); ws['!cols'] = widths; return ws; };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet(all), 'All students');
    const boards = [...new Set(all.map((r) => r.Board))].sort((a, b) => (a === 'No board' ? 1 : b === 'No board' ? -1 : a.localeCompare(b)));
    for (const b of boards) {
      XLSX.utils.book_append_sheet(wb, sheet(all.filter((r) => r.Board === b)), (b === 'No board' ? 'No board' : `Board ${b}`).slice(0, 31).replace(/[\\/?*[\]:]/g, '-'));
    }
    XLSX.writeFile(wb, `${data.round.title} - students by board.xlsx`);
  };
  const exportSheet = () => {
    const rows = data.teams.flatMap((t) => {
      const p = projectById.get(t.projectId);
      return t.members.map((m) => {
        const s = data.people[m.userId];
        return {
          Team: t.number,
          'Project code': p?.code || '',
          Project: p?.title || '',
          Faculty: p?.facultyName || '',
          'Mentor board': p?.mentorBoard || '',
          Student: s?.name || '',
          'Registration no': s?.registrationNumber || '',
          Section: s?.section || '',
          Email: s?.email || '',
          'Got their': m.matchedRank ? `${ordinal(m.matchedRank)} choice` : responded.has(m.userId) ? 'None of their choices' : 'Did not choose',
          'Proposed team kept': m.proposalId ? 'Yes' : '',
        };
      });
    });
    const selectedRows = data.selections.map((x) => {
      const p = projectById.get(x.projectId);
      const s = data.people[x.userId];
      const pref = data.students.find((st) => st.id === x.userId)?.preferences.find((pp) => pp.projectId === x.projectId);
      return {
        'Project code': p?.code || '',
        Project: p?.title || '',
        Faculty: p?.facultyName || '',
        'Mentor board': p?.mentorBoard || '',
        Student: s?.name || '',
        'Registration no': s?.registrationNumber || '',
        Section: s?.section || '',
        Email: s?.email || '',
        Applied: pref ? `${ordinal(pref.rank)} choice` : 'Did not apply',
      };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Teams');
    if (selectedRows.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(selectedRows), 'Selected');
    XLSX.writeFile(wb, `${round.title} - teams.xlsx`);
  };

  const match = (t: Team) => {
    if (!q.trim()) return true;
    const p = projectById.get(t.projectId);
    const hay = [`team ${t.number}`, p?.code, p?.title, p?.facultyName, ...t.members.map((m) => `${data.people[m.userId]?.name} ${data.people[m.userId]?.registrationNumber}`)].join(' ').toLowerCase();
    return hay.includes(q.toLowerCase());
  };
  const teamOptions = data.teams.map((t) => ({ id: t.id, label: `Team ${t.number} · ${projectById.get(t.projectId)?.code} (${t.members.length})` }));

  if (round.status === 'DRAFT' || round.status === 'OPEN') {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
        <FiShuffle className="mx-auto h-8 w-8 text-gray-300" />
        <p className="mt-3 font-semibold text-gray-900">Teams are made after choices close</p>
        <p className="mt-1 text-sm text-gray-500">Close the round to students first; then make teams here, adjust them, and publish.</p>
      </div>
    );
  }
  const pct = (n: number) => (summary && summary.responders ? `${Math.round((n / summary.responders) * 100)}%` : '');

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {editable && !published && (
          <button type="button" className={primary} disabled={busy} onClick={run}>
            {busy ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiShuffle className="h-4 w-4" />} {data.teams.length ? 'Make teams again' : 'Make teams'}
          </button>
        )}
        {data.teams.length > 0 && <button type="button" className={ghost} onClick={exportByBoard}><FiDownload className="h-4 w-4" /> Students by board (Excel)</button>}
        {data.teams.length > 0 && <button type="button" className={ghost} onClick={exportSheet}><FiDownload className="h-4 w-4" /> Full team sheet</button>}
        {editable && data.teams.length > 0 && (
          <select className={fieldAuto} value="" disabled={busy} onChange={(e) => newTeam(e.target.value)}>
            <option value="">+ Empty team on…</option>
            {teamProjects.map((p) => <option key={p.id} value={p.id}>{p.code} {p.title.slice(0, 60)}</option>)}
          </select>
        )}
        <div className="relative ml-auto min-w-[200px]">
          <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams, projects, students" className={`${field} pl-9`} />
        </div>
      </div>
      {published && <p className="rounded-xl bg-blue-50 px-4 py-2.5 text-sm text-blue-800">Teams are published. You can still move students, change a team&apos;s project or board, add or remove teams — students see the change straight away.</p>}
      {data.teams.some((t) => projectById.get(t.projectId)?.selectionMode === 'SELECTION') && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          Some teams are on projects that are now filled by selection. Click <b>Make teams again</b> to rebuild the teams without them.
        </p>
      )}

      {summary && data.teams.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat value={summary.byRank[1]} label={`got their 1st choice ${pct(summary.byRank[1])}`} tone="text-emerald-600" />
          <Stat value={summary.byRank[2]} label={`2nd choice ${pct(summary.byRank[2])}`} tone="text-sky-600" />
          <Stat value={summary.byRank[3]} label={`3rd choice ${pct(summary.byRank[3])}`} tone="text-indigo-600" />
          <Stat value={summary.byRank.other} label="none of their choices" />
          <Stat value={summary.nonResponders} label="did not choose (teamed together)" tone="text-rose-600" />
          <Stat value={`${summary.proposalsIntact}/${summary.proposals}`} label="proposed teams kept together" />
          {summary.selected ? <Stat value={summary.selected} label="selected on merit (not teamed)" tone="text-violet-600" /> : null}
        </div>
      )}
      {summary && data.teams.length > 0 && (
        <p className="text-xs text-gray-500">
          {summary.teams} teams — {Object.entries(summary.teamSizes).sort(([a], [b]) => Number(b) - Number(a)).map(([size, n]) => `${n} of ${size}`).join(', ')}.
          {' '}Up to {summary.teamsPerProject} teams per project{round.teamsPerProject ? '' : ' (automatic)'}.
          {summary.overCapacity.length > 0 && ` ${summary.overCapacity.length} project(s) went over their team limit.`}
          {' '}The counts above are from when teams were made; changes by hand show in the teams below.
        </p>
      )}

      {data.teams.length > 0 && byBoard.size > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-gray-600">Teams by mentor board{round.balanceBoards ? ' (balanced)' : ''}:</span>
          {[...byBoard.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([b, n]) => (
            <span key={b} className="rounded-full border border-gray-200 bg-white px-2.5 py-1 font-semibold text-gray-700">Board {b} · {n}</span>
          ))}
          <button type="button" disabled={busy} onClick={() => evenBoards(false)}
            className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50">
            Even out boards by moving projects…
          </button>
        </div>
      )}
      {plan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPlan(null)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900">Move {plan.moves.length} project{plan.moves.length === 1 ? '' : 's'} to other boards</h3>
            <p className="mt-1 text-sm text-gray-500">Each project moves with all its teams. Students and teams do not change; only the board that looks after them.</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              {(['before', 'after'] as const).map((k) => (
                <div key={k} className="rounded-xl bg-gray-50 p-3">
                  <p className="font-semibold uppercase tracking-wide text-gray-500">{k === 'before' ? 'Now' : 'After'}</p>
                  <p className="mt-1 text-gray-800">{Object.entries(plan[k]).map(([b, n]) => `${b} ${n}`).join(' · ')}</p>
                </div>
              ))}
            </div>
            <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-sm">
              {plan.moves.map((m) => (
                <li key={m.projectId} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-1.5">
                  <b className="w-10">{m.code}</b>
                  <span className="min-w-0 flex-1 truncate text-gray-600">{projectById.get(m.projectId)?.title}</span>
                  <span className="flex-none text-xs text-gray-500">{m.teams} team{m.teams === 1 ? '' : 's'}</span>
                  <span className="flex-none text-xs font-semibold text-gray-800">{m.from} → {m.to}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={ghost} onClick={() => setPlan(null)}>Cancel</button>
              <button type="button" className={primary} disabled={busy} onClick={() => evenBoards(true)}>
                {busy && <FiLoader className="h-4 w-4 animate-spin" />} Move projects
              </button>
            </div>
          </div>
        </div>
      )}

      {unplaced.length > 0 && data.teams.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-sm font-semibold text-amber-900">{unplaced.length} student{unplaced.length === 1 ? '' : 's'} not in a team</p>
          <ul className="mt-2 space-y-1.5">
            {unplaced.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium text-gray-900">{s.name}</span>
                <span className="text-xs text-gray-500">{s.registrationNumber} {s.section}</span>
                {editable && (
                  <select className={`${fieldAuto} ml-auto py-1 text-xs`} value="" disabled={busy} onChange={(e) => e.target.value && move(s.id, e.target.value)}>
                    <option value="">Add to team…</option>
                    {teamOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {data.teams.filter(match).map((t) => {
          const p = projectById.get(t.projectId);
          const small = t.members.length < round.minTeamSize;
          return (
            <div key={t.id} className={`rounded-2xl border bg-white p-4 ${small ? 'border-rose-300' : 'border-gray-200'}`}>
              <div className="flex flex-wrap items-start gap-2">
                <span className="rounded-full bg-gray-900 px-2.5 py-0.5 text-xs font-bold text-white">Team {t.number}</span>
                {t.kind === 'NON_RESPONDER' && <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">Did not choose</span>}
                {t.kind === 'MANUAL' && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600">Added by hand</span>}
                <span className={`ml-auto text-xs font-semibold ${small ? 'text-rose-600' : 'text-gray-400'}`}>{t.members.length}/{round.teamSize}</span>
              </div>
              {editable ? (
                <select className={`${field} mt-2 py-1.5 font-semibold`} value={t.projectId} disabled={busy} onChange={(e) => changeProject(t, e.target.value)}>
                  {teamProjects.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.title}</option>)}
                </select>
              ) : (
                <p className="mt-2 text-sm font-semibold text-gray-900">{p?.code} · {p?.title}</p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                {p?.facultyName && <span>{p.facultyName}</span>}
                <label className="inline-flex items-center gap-1">
                  Board
                  <select className="rounded-lg border border-gray-200 bg-white px-1.5 py-0.5 text-xs font-semibold text-gray-800" disabled={busy}
                    value={t.board || p?.mentorBoard || ''} onChange={(e) => changeBoard(t, e.target.value)}>
                    {!(t.board || p?.mentorBoard) && <option value="">—</option>}
                    {allBoards.map((b) => <option key={b} value={b}>{b}{b === p?.mentorBoard ? ' (project)' : ''}</option>)}
                  </select>
                </label>
                {t.board && t.board !== p?.mentorBoard && <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">moved from {p?.mentorBoard || '—'}</span>}
              </div>
              <ul className="mt-3 space-y-1.5">
                {t.members.map((m) => {
                  const s = data.people[m.userId];
                  const rankKey = m.matchedRank ? String(m.matchedRank) : '0';
                  return (
                    <li key={m.userId} className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium text-gray-900">{s?.name || 'Student'}</span>
                        <span className="ml-1.5 text-xs text-gray-400">{s?.registrationNumber}{s?.section ? ` · ${s.section}` : ''}{s?.withdrawn ? ' · withdrawn' : ''}</span>
                      </span>
                      {m.proposalId && <FiUsers className="h-3.5 w-3.5 flex-none text-blue-500" aria-label="came with their proposed team" />}
                      <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold ${RANK_TONE[rankKey] || RANK_TONE[0]}`}>
                        {m.matchedRank ? ordinal(m.matchedRank) : responded.has(m.userId) ? 'other' : 'no choice'}
                      </span>
                      {editable && (
                        <select aria-label="Move to" className="w-24 flex-none rounded-lg border border-gray-200 bg-white px-1 py-1 text-xs text-gray-600" value="" disabled={busy}
                          onChange={(e) => e.target.value && move(m.userId, e.target.value === 'none' ? null : e.target.value)}>
                          <option value="">Move…</option>
                          {teamOptions.filter((o) => o.id !== t.id).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                          <option value="none">Take out of team</option>
                        </select>
                      )}
                    </li>
                  );
                })}
                {!t.members.length && (
                  <li className="flex items-center justify-between text-sm text-gray-400">
                    Empty team
                    {editable && <button type="button" className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => dropTeam(t)}>Remove</button>}
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
      {!data.teams.length && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
          No teams yet. <b>Make teams</b> groups students by their choices: proposed teams are kept together where the project has room,
          everyone else gets the best choice available, teams aim for {round.teamSize} (at least {round.minTeamSize}),
          and students who chose nothing are teamed with each other. You can adjust any team before publishing.
        </div>
      )}
    </section>
  );
}

// Which faculty sit on each mentor board (they approve swaps), whether
// students may ask to swap, and every swap request in the round.
type BoardMembers = { board: string; members: { userId: string; name: string; email: string; role: string }[] }[];
function BoardsTab({ data, reload }: { data: ManageData; reload: () => Promise<void> }) {
  const { round } = data;
  const [boards, setBoards] = useState<BoardMembers | null>(null);
  const [swaps, setSwaps] = useState<Swap[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [b, s] = await Promise.all([
        apiClient.get(`/projects/rounds/${round.id}/board-members`),
        apiClient.get(`/projects/rounds/${round.id}/swaps`),
      ]);
      setBoards(b.data.boards);
      setSwaps(s.data.swaps);
    } catch (e) {
      toast.error(errorOf(e, 'Could not load the boards'));
    }
  }, [round.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<{ data: { message?: string } }>, after?: () => Promise<void>) => {
    setBusy(true);
    try {
      const { data: r } = await fn();
      if (r?.message) toast.success(r.message);
      await load();
      if (after) await after();
    } catch (e) {
      toast.error(errorOf(e, 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  };
  const teamsOn = (b: string) => data.teams.filter((t) => (t.board || data.projects.find((p) => p.id === t.projectId)?.mentorBoard || '') === b).length;
  const published = round.status === 'PUBLISHED';

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiRepeat className="h-4 w-4 text-blue-600" /> Student swaps</h3>
            <p className="mt-1 max-w-2xl text-sm text-gray-600">
              A student asks a student in another team to swap. When the other student accepts, a faculty member from each team&apos;s board approves
              (one approval if both teams are on the same board). Admin and HOD can approve for any board.
            </p>
            {!published && <p className="mt-2 text-sm font-medium text-amber-700">Swaps can be opened once the teams are published.</p>}
          </div>
          <div className="flex flex-col gap-2">
            <Toggle on={!!round.swapsOpen} disabled={busy || !published} label="Swapping"
              onChange={(v) => run(() => apiClient.patch(`/projects/rounds/${round.id}`, { swapsOpen: v }).then(() => ({ data: { message: v ? 'Swapping turned on — students can ask to swap' : 'Swapping turned off' } })), reload)} />
            <Toggle on={round.chatOpen !== false} disabled={busy || !published} label="Team chat"
              onChange={(v) => run(() => apiClient.patch(`/projects/rounds/${round.id}`, { chatOpen: v }).then(() => ({ data: { message: v ? 'Team chat turned on' : 'Team chat turned off — students can read but not send' } })), reload)} />
          </div>
        </div>
        <div className="mt-4">
          {swaps ? <SwapList swaps={swaps} onDone={() => { load(); reload(); }} showAll /> : <Spinner />}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-gray-900">Board faculty</h3>
            <p className="mt-1 text-sm text-gray-600">Faculty on a board see the swaps for its teams and approve them. Every faculty member can see all teams.</p>
          </div>
          <button type="button" className={ghost} disabled={busy} onClick={() => run(() => apiClient.post(`/projects/rounds/${round.id}/board-members/fill`))}>
            <FiUsers className="h-4 w-4" /> Add project faculty to their boards
          </button>
        </div>
        {!boards ? <Spinner /> : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {boards.map((b) => (
              <div key={b.board} className="rounded-xl border border-gray-200 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-gray-900">Board {b.board} <span className="text-xs font-normal text-gray-500">· {teamsOn(b.board)} teams</span></p>
                  <button type="button" className="rounded-lg border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50" onClick={() => setAdding(b.board)}>
                    <FiPlus className="mr-1 inline h-3 w-3" />Add faculty
                  </button>
                </div>
                {!b.members.length ? <p className="mt-2 text-sm text-rose-600">No faculty yet — nobody can approve this board&apos;s swaps except admin/HOD.</p> : (
                  <ul className="mt-2 space-y-1">
                    {b.members.map((m) => (
                      <li key={m.userId} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-sm">
                        <span className="min-w-0 truncate"><b className="font-medium text-gray-900">{m.name}</b> <span className="text-xs text-gray-500">{m.email}</span></span>
                        <button type="button" aria-label="Remove" disabled={busy} className="text-gray-400 hover:text-rose-600"
                          onClick={() => window.confirm(`Take ${m.name} off Board ${b.board}?`) && run(() => apiClient.post(`/projects/rounds/${round.id}/board-members/remove`, { board: b.board, userId: m.userId }))}>
                          <FiX className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {adding && <AddFaculty board={adding} onClose={() => setAdding(null)}
        onPick={(userId) => run(() => apiClient.post(`/projects/rounds/${round.id}/board-members`, { board: adding, userId }))} />}
    </div>
  );
}

function AddFaculty({ board, onClose, onPick }: { board: string; onClose: () => void; onPick: (userId: string) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ userId: string; name: string; email: string; role: string }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      apiClient.get('/projects/faculty-search', { params: { q } }).then(({ data }) => setHits(data.people)).catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-gray-900">Add faculty to Board {board}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"><FiX className="h-5 w-5" /></button>
        </div>
        <div className="relative mt-3">
          <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" className={`${field} pl-9`} />
        </div>
        <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
          {q.trim().length >= 2 && hits.map((h) => (
            <li key={h.userId}>
              <button type="button" className="w-full rounded-lg px-3 py-2 text-left hover:bg-blue-50" onClick={() => { onPick(h.userId); onClose(); }}>
                <span className="block text-sm font-semibold text-gray-900">{h.name}</span>
                <span className="block text-xs text-gray-500">{h.email} · {h.role}</span>
              </button>
            </li>
          ))}
          {q.trim().length >= 2 && !hits.length && <li className="px-3 py-2 text-sm text-gray-500">No faculty account matches.</li>}
        </ul>
      </div>
    </div>
  );
}

function Toggle({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className="inline-flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50">
      {label}
      <span className={`inline-flex items-center gap-2 text-xs ${on ? 'text-emerald-700' : 'text-gray-500'}`}>
        {on ? 'On' : 'Off'}
        <span className={`relative h-5 w-9 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-gray-300'}`}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${on ? 'left-[18px]' : 'left-0.5'}`} />
        </span>
      </span>
    </button>
  );
}

// The rubric faculty mark against, and the averaged results.
type Results = {
  rubric: Criterion[];
  max: number;
  teams: {
    id: string; number: number; projectCode: string; projectTitle: string; board: string | null; average: number | null;
    students: {
      id: string; name: string; registrationNumber: string; section: string; assessors: number; final: number | null;
      criteria: Record<string, number | null>;
      marks: { facultyId: string; faculty: string; scores: Record<string, number>; total: number; complete: boolean; comment: string }[];
    }[];
  }[];
};
function AssessTab({ data, reload }: { data: ManageData; reload: () => Promise<void> }) {
  const { round } = data;
  const [rows, setRows] = useState<{ id: string; name: string; max: string; description: string }[]>(
    () => (round.rubric || []).map((c) => ({ id: c.id, name: c.name, max: String(c.max), description: c.description || '' })),
  );
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Results | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const loadResults = useCallback(() => apiClient.get(`/projects/rounds/${round.id}/results`).then(({ data: d }) => setRes(d))
    .catch((e) => toast.error(errorOf(e, 'Could not load results'))), [round.id]);
   
  useEffect(() => { loadResults(); }, [loadResults]);

  const marked = res ? res.teams.filter((t) => t.students.some((s) => s.assessors > 0)).length : 0;
  const save = async () => {
    setBusy(true);
    try {
      const { data: r } = await apiClient.put(`/projects/rounds/${round.id}/rubric`, { criteria: rows.map((x) => ({ ...x, max: Number(x.max) })) });
      toast.success(r.message);
      setRows(r.rubric.map((c: Criterion) => ({ id: c.id, name: c.name, max: String(c.max), description: c.description || '' })));
      await reload();
      await loadResults();
    } catch (e) {
      toast.error(errorOf(e, 'Could not save the rubric'));
    } finally {
      setBusy(false);
    }
  };
  const exportResults = () => {
    if (!res) return;
    const students = res.teams.flatMap((t) => t.students.map((s) => ({ t, s })));
    const main = students.map(({ t, s }) => ({
      Team: t.number, Project: `${t.projectCode} ${t.projectTitle}`, Board: t.board || '', Student: s.name, 'Reg no': s.registrationNumber, Section: s.section,
      ...Object.fromEntries(res.rubric.map((c) => [`${c.name} (/${c.max}, avg)`, s.criteria[c.id] ?? ''])),
      [`Final (/${res.max}, avg)`]: s.final ?? '', 'Faculty who marked': s.assessors, 'Team average': t.average ?? '',
    }));
    const detail = students.flatMap(({ t, s }) => s.marks.map((mk) => ({
      Team: t.number, Project: t.projectCode, Board: t.board || '', Student: s.name, 'Reg no': s.registrationNumber, Faculty: mk.faculty,
      ...Object.fromEntries(res.rubric.map((c) => [`${c.name} (/${c.max})`, mk.scores[c.id] ?? ''])),
      Total: mk.total, Complete: mk.complete ? 'Yes' : 'No', Comment: mk.comment,
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(main), 'Final marks');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detail), 'Marks by faculty');
    XLSX.writeFile(wb, `${round.title.replace(/[^a-z0-9]+/gi, '-')}-assessment.xlsx`);
  };
  const term = q.trim().toLowerCase();
  const teams = (res?.teams || []).filter((t) => !term || `${t.projectCode} ${t.projectTitle} team ${t.number} board ${t.board}`.toLowerCase().includes(term)
    || t.students.some((s) => `${s.name} ${s.registrationNumber}`.toLowerCase().includes(term)));

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <h3 className="text-base font-bold text-gray-900">Rubric</h3>
        <p className="mt-1 text-sm text-gray-600">Faculty mark each student on these criteria. Students never see marks. A student&apos;s final mark is the average of all faculty who marked them; a team&apos;s mark is the average of its students.</p>
        <div className="mt-4 space-y-2">
          {rows.map((r, i) => (
            <div key={r.id || i} className="grid gap-2 sm:grid-cols-[1fr_110px_1.4fr_auto]">
              <input className={field} placeholder="Criterion, e.g. Presentation" value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input className={field} inputMode="decimal" placeholder="Max marks" value={r.max} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, max: e.target.value } : x)))} />
              <input className={field} placeholder="What to look for (optional)" value={r.description} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <button type="button" aria-label="Remove criterion" className={ghost} onClick={() => setRows(rows.filter((_, j) => j !== i))}><FiTrash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={ghost} onClick={() => setRows([...rows, { id: '', name: '', max: '10', description: '' }])}><FiPlus className="h-4 w-4" /> Add criterion</button>
          <span className="text-sm text-gray-500">Total {rows.reduce((n, r) => n + (Number(r.max) || 0), 0)} marks</span>
          <button type="button" className={`${primary} ml-auto`} disabled={busy} onClick={save}>{busy && <FiLoader className="h-4 w-4 animate-spin" />} Save rubric</button>
        </div>
        {marked > 0 && <p className="mt-2 text-xs text-amber-700">Marks already given are kept. A criterion you remove no longer counts; one you add starts blank.</p>}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-gray-900">Results</h3>
            {res && <p className="mt-1 text-sm text-gray-500">{marked} of {res.teams.length} teams have marks · out of {res.max}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px]">
              <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={`${field} pl-9`} />
            </div>
            <button type="button" className={ghost} disabled={!res} onClick={exportResults}><FiDownload className="h-4 w-4" /> Excel</button>
          </div>
        </div>
        {!res ? <Spinner /> : (
          <div className="mt-4 space-y-2">
            {teams.map((t) => (
              <div key={t.id} className="rounded-xl border border-gray-200">
                <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left">
                  <span className="rounded-full bg-gray-900 px-2.5 py-0.5 text-xs font-bold text-white">Team {t.number}</span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">Board {t.board || '—'}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">{t.projectCode} · {t.projectTitle}</span>
                  <span className="text-sm text-gray-600">{t.average !== null ? <>Team avg <b className="text-gray-900">{t.average}</b>/{res.max}</> : 'Not marked'}</span>
                  {open === t.id ? <FiChevronUp className="h-4 w-4 text-gray-400" /> : <FiChevronDown className="h-4 w-4 text-gray-400" />}
                </button>
                {open === t.id && (
                  <div className="overflow-x-auto border-t border-gray-100 px-4 py-3">
                    <table className="w-full min-w-[560px] text-sm">
                      <thead>
                        <tr className="text-left text-xs text-gray-500">
                          <th className="py-1 pr-3 font-semibold">Student</th>
                          {res.rubric.map((c) => <th key={c.id} className="px-2 py-1 font-semibold">{c.name} /{c.max}</th>)}
                          <th className="px-2 py-1 font-semibold">Final /{res.max}</th>
                          <th className="px-2 py-1 font-semibold">Marked by</th>
                        </tr>
                      </thead>
                      <tbody>
                        {t.students.map((s) => (
                          <tr key={s.id} className="border-t border-gray-100 align-top">
                            <td className="py-2 pr-3"><p className="font-medium text-gray-900">{s.name}</p><p className="text-xs text-gray-500">{s.registrationNumber}</p></td>
                            {res.rubric.map((c) => <td key={c.id} className="px-2 py-2">{s.criteria[c.id] ?? '—'}</td>)}
                            <td className="px-2 py-2 font-semibold text-gray-900">{s.final ?? '—'}</td>
                            <td className="px-2 py-2 text-xs text-gray-600">{s.marks.map((mk) => `${mk.faculty} (${mk.total})`).join(', ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
