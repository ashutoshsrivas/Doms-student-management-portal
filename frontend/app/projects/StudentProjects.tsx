'use client';

// The student's side of a project round: browse projects, keep a ranked
// list of choices, propose a team, answer invitations — and, once teams are
// published, see their team.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FiArrowDown, FiArrowUp, FiCheck, FiChevronDown, FiChevronUp, FiClock, FiLoader, FiMail,
  FiPlus, FiSearch, FiUserPlus, FiUsers, FiX, FiTrash2, FiLock, FiAward, FiStar,
} from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import SwapPanel from './SwapPanel';
import TeamSpace from './TeamSpace';
import ProjectDetail from './ProjectDetail';
import {
  StudentRound, Project, StudentProposal, Person, MemberStatus,
  STATUS_LABEL, STATUS_TONE, ordinal, domainsOf, errorOf, fmtDateTime,
} from './types';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50';
const primary = `${btn} bg-blue-600 text-white hover:bg-blue-700`;
const ghost = `${btn} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`;

const MEMBER_TONE: Record<string, string> = {
  ACCEPTED: 'bg-emerald-50 text-emerald-700',
  INVITED: 'bg-amber-50 text-amber-700',
  DECLINED: 'bg-gray-100 text-gray-500 line-through',
  LEFT: 'bg-gray-100 text-gray-500 line-through',
  PROPOSER: 'bg-blue-50 text-blue-700',
};
const MEMBER_LABEL: Record<string, string> = {
  ACCEPTED: 'Accepted', INVITED: 'Invited', DECLINED: 'Declined', LEFT: 'Left', PROPOSER: 'Proposed',
};

export default function StudentProjects() {
  const [rounds, setRounds] = useState<StudentRound[] | null>(null);
  const [active, setActive] = useState(0);

  const load = useCallback(() => apiClient.get('/projects/my')
      .then(({ data }) => setRounds(data.rounds))
      .catch((e) => { toast.error(errorOf(e, 'Could not load projects')); setRounds([]); }), []);
  // Fetch on mount; the state is set when the request answers.
   
  useEffect(() => { load(); }, [load]);

  if (!rounds) return <div className="flex justify-center py-20"><FiLoader className="h-6 w-6 animate-spin text-gray-400" /></div>;
  if (!rounds.length) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
        <FiUsers className="mx-auto h-10 w-10 text-gray-300" />
        <h1 className="mt-3 text-lg font-bold text-gray-900">No projects yet</h1>
        <p className="mt-1 text-sm text-gray-500">When projects open for your session, you will choose them here.</p>
      </div>
    );
  }
  const view = rounds[Math.min(active, rounds.length - 1)];
  const replace = (next: StudentRound) => setRounds(rounds.map((r) => (r.round.id === next.round.id ? next : r)));

  return (
    <div className="space-y-5">
      {rounds.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {rounds.map((r, i) => (
            <button key={r.round.id} type="button" onClick={() => setActive(i)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${i === active ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 border border-gray-200'}`}>
              {r.round.title}
            </button>
          ))}
        </div>
      )}
      <RoundView key={view.round.id} data={view} onChange={replace} onRefresh={async () => { await load(); }} />
    </div>
  );
}

function RoundView({ data, onChange, onRefresh }: { data: StudentRound; onChange: (d: StudentRound) => void; onRefresh: () => Promise<void> }) {
  const { round, projects, preferences, proposals, team, selection } = data;
  const [busy, setBusy] = useState(false);
  const [proposeFor, setProposeFor] = useState<{ project: Project; proposal?: StudentProposal } | null>(null);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const proposalById = useMemo(() => new Map(proposals.map((p) => [p.id, p])), [proposals]);
  const invitations = proposals.filter((p) => p.myStatus === 'INVITED');
  const full = preferences.length >= round.preferenceCount;
  const open = round.isOpen;

  const act = async (fn: () => Promise<{ data: StudentRound }>, done?: string) => {
    setBusy(true);
    try {
      const { data: next } = await fn();
      onChange(next);
      if (done) toast.success(done);
      return true;
    } catch (e) {
      toast.error(errorOf(e, 'Something went wrong'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const base = `/projects/rounds/${round.id}`;
  const add = (p: Project) => act(() => apiClient.post(`${base}/preferences`, { projectId: p.id }), 'Added to your choices');
  const remove = (projectId: string) => {
    const pref = preferences.find((p) => p.projectId === projectId);
    const proposal = pref?.proposalId ? proposalById.get(pref.proposalId) : undefined;
    const msg = proposal
      ? proposal.isProposer
        ? 'This withdraws your team proposal. Classmates who accepted keep the project as their own choice. Continue?'
        : 'This takes you out of the proposed team. Continue?'
      : 'Remove this project from your choices?';
    if (!window.confirm(msg)) return;
    act(() => apiClient.delete(`${base}/preferences/${projectId}`), 'Removed');
  };
  const move = (i: number, dir: -1 | 1) => {
    const ids = preferences.map((p) => p.projectId);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act(() => apiClient.put(`${base}/preferences/order`, { projectIds: ids }));
  };
  const respond = (p: StudentProposal, accept: boolean) =>
    act(() => apiClient.post(`/projects/proposals/${p.id}/respond`, { accept }), accept ? 'You joined the team' : 'Invitation declined');

  return (
    <>
      {/* Header */}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="h-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{round.sessionName}</p>
              <h1 className="mt-1 text-2xl font-bold text-gray-900">{round.title}</h1>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_TONE[round.status]}`}>
              {round.status === 'OPEN' && !open ? 'Closed' : STATUS_LABEL[round.status]}
            </span>
          </div>
          {round.instructions && <p className="mt-3 whitespace-pre-line text-sm text-gray-600">{round.instructions}</p>}
          {open ? (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-600">
              <span>Choose <b>{round.preferenceCount} projects</b> in order of preference — on your own, or by proposing a team of up to {round.teamSize}.</span>
              {round.closesAt && <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700"><FiClock className="h-4 w-4" /> Closes {fmtDateTime(round.closesAt)}</span>}
            </div>
          ) : round.status !== 'PUBLISHED' && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
              <FiLock className="h-4 w-4" /> Choices are closed. Teams are being made — they will appear here.
            </p>
          )}
        </div>
      </section>

      {/* Published team */}
      {round.status === 'PUBLISHED' && (
        selection ? <SelectionCard selection={selection} project={projectById.get(selection.projectId)} />
        : team ? <TeamCard team={team} project={projectById.get(team.projectId)} rank={preferences.find((p) => p.projectId === team.projectId)?.rank} />
          : <p className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-600">You have not been placed in a team. Please contact the programme office.</p>
      )}
      {round.status === 'PUBLISHED' && !selection && team && <TeamSpace roundId={round.id} />}
      {round.status === 'PUBLISHED' && !selection && <SwapPanel data={data} onRefresh={onRefresh} />}

      {/* Invitations */}
      {open && invitations.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiMail className="h-4 w-4 text-amber-600" /> Team invitations</h2>
          <p className="mt-1 text-sm text-gray-600">Accepting uses one of your {round.preferenceCount} choices{full ? ' — you have none left, so remove one first' : ''}.</p>
          <div className="mt-4 space-y-3">
            {invitations.map((p) => {
              const project = projectById.get(p.projectId);
              return (
                <div key={p.id} className="rounded-xl border border-amber-200 bg-white p-4">
                  <p className="text-sm text-gray-500"><b className="text-gray-900">{p.proposer.name}</b> invited you to a team for</p>
                  <p className="mt-0.5 font-semibold text-gray-900">{project?.code} · {project?.title}</p>
                  <MemberChips proposal={p} />
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy} className={primary} onClick={() => respond(p, true)}><FiCheck className="h-4 w-4" /> Accept</button>
                    <button type="button" disabled={busy} className={ghost} onClick={() => respond(p, false)}>Decline</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* My choices */}
      {round.status !== 'PUBLISHED' && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-gray-900">My choices</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${full ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
              {preferences.length} of {round.preferenceCount} chosen
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {Array.from({ length: Math.max(round.preferenceCount, preferences.length) }).map((_, i) => {
              const pref = preferences[i];
              if (!pref) {
                return (
                  <div key={`empty-${i}`} className="flex items-center gap-3 rounded-xl border border-dashed border-gray-300 px-4 py-4 text-sm text-gray-400">
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-400">{i + 1}</span>
                    {open ? 'Pick a project below, propose a team, or accept an invitation' : 'Not chosen'}
                  </div>
                );
              }
              const project = projectById.get(pref.projectId);
              const proposal = pref.proposalId ? proposalById.get(pref.proposalId) : undefined;
              return (
                <div key={pref.projectId} className="rounded-xl border border-gray-200 p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{ordinal(i + 1)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900">{project?.code} · {project?.title}</p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {project?.selectionMode === 'SELECTION'
                          ? 'Application — students for this project are selected on merit'
                          : proposal ? (proposal.isProposer ? 'Your proposed team' : `Team proposed by ${proposal.proposer.name}`) : 'Your own choice'}
                      </p>
                      {proposal && <MemberChips proposal={proposal} />}
                    </div>
                    {open && (
                      <div className="flex flex-none items-center gap-1">
                        <IconBtn label="Move up" disabled={busy || i === 0} onClick={() => move(i, -1)}><FiArrowUp /></IconBtn>
                        <IconBtn label="Move down" disabled={busy || i === preferences.length - 1} onClick={() => move(i, 1)}><FiArrowDown /></IconBtn>
                        <IconBtn label="Remove" disabled={busy} onClick={() => remove(pref.projectId)}><FiTrash2 /></IconBtn>
                      </div>
                    )}
                  </div>
                  {open && proposal?.isProposer && (
                    <ProposerTools proposal={proposal} teamSize={round.teamSize} busy={busy}
                      onInvite={() => project && setProposeFor({ project, proposal })}
                      onCancel={(userId) => act(() => apiClient.post(`/projects/proposals/${proposal.id}/cancel-invite`, { userId }), 'Invitation cancelled')} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Catalogue — once teams are published, students see their own team only */}
      {round.status !== 'PUBLISHED' && <Catalogue projects={projects} data={data} busy={busy} onAdd={add} onPropose={(project) => setProposeFor({ project })} />}

      {proposeFor && (
        <ProposeDialog roundId={round.id} teamSize={round.teamSize} project={proposeFor.project} proposal={proposeFor.proposal}
          onClose={() => setProposeFor(null)}
          onDone={(next) => { onChange(next); setProposeFor(null); }} />
      )}
    </>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-30">
      {children}
    </button>
  );
}

function MemberChips({ proposal }: { proposal: StudentProposal }) {
  const people: (Person & { status: string })[] = [{ ...proposal.proposer, status: 'PROPOSER' }, ...proposal.members];
  const accepted = 1 + proposal.members.filter((m) => m.status === 'ACCEPTED').length;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1.5">
        {people.map((m) => (
          <span key={m.id} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${MEMBER_TONE[m.status] || 'bg-gray-100'}`}
            title={MEMBER_LABEL[m.status]}>
            {m.name}{m.status === 'INVITED' ? ' · invited' : ''}
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-gray-400">{accepted} in the team so far</p>
    </div>
  );
}

function ProposerTools({ proposal, teamSize, busy, onInvite, onCancel }: {
  proposal: StudentProposal; teamSize: number; busy: boolean; onInvite: () => void; onCancel: (userId: string) => void;
}) {
  const live = proposal.members.filter((m) => m.status === 'INVITED' || m.status === 'ACCEPTED');
  const pending = proposal.members.filter((m) => m.status === 'INVITED');
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
      {live.length < teamSize - 1 && (
        <button type="button" className={ghost} disabled={busy} onClick={onInvite}><FiUserPlus className="h-4 w-4" /> Invite more</button>
      )}
      {pending.map((m) => (
        <button key={m.id} type="button" disabled={busy} onClick={() => onCancel(m.id)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-gray-500 hover:bg-gray-100">
          <FiX className="h-3 w-3" /> Cancel {m.name.split(' ')[0]}&apos;s invite
        </button>
      ))}
    </div>
  );
}

function Catalogue({ projects, data, busy, onAdd, onPropose }: {
  projects: Project[]; data: StudentRound; busy: boolean; onAdd: (p: Project) => void; onPropose: (p: Project) => void;
}) {
  const [q, setQ] = useState('');
  const [domain, setDomain] = useState('');
  const domains = useMemo(() => [...new Set(projects.flatMap((p) => domainsOf(p.domain)))].sort(), [projects]);
  const anyHighlighted = projects.some((p) => p.highlighted);
  const shown = projects.filter((p) => {
    if (domain === '★' && !p.highlighted) return false;
    if (domain && domain !== '★' && !domainsOf(p.domain).includes(domain)) return false;
    if (!q.trim()) return true;
    const hay = `${p.code} ${p.title} ${p.domain} ${p.problem} ${p.skills}`.toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  });
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Projects</h2>
          <p className="text-sm text-gray-500">{projects.length} projects. Read one to see the full brief.</p>
        </div>
        <div className="relative w-full sm:w-72">
          <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects or skills"
            className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-400 focus:outline-none" />
        </div>
      </div>
      {(domains.length > 1 || anyHighlighted) && (
        <div className="flex flex-wrap gap-2">
          {anyHighlighted && (
            <button type="button" onClick={() => setDomain(domain === '★' ? '' : '★')}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${domain === '★' ? 'bg-amber-500 text-white' : 'border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'}`}>
              <FiStar className="h-3 w-3" /> Highlighted
            </button>
          )}
          {['', ...domains].map((d) => (
            <button key={d || 'all'} type="button" onClick={() => setDomain(d)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${domain === d ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}>
              {d || 'All'}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map((p) => <ProjectCard key={p.id} project={p} data={data} busy={busy} onAdd={onAdd} onPropose={onPropose} />)}
        {!shown.length && <p className="text-sm text-gray-500">No project matches.</p>}
      </div>
    </section>
  );
}

function ProjectCard({ project, data, busy, onAdd, onPropose }: {
  project: Project; data: StudentRound; busy: boolean; onAdd: (p: Project) => void; onPropose: (p: Project) => void;
}) {
  const [open, setOpen] = useState(false);
  const { round, preferences } = data;
  const pref = preferences.find((x) => x.projectId === project.id);
  const full = preferences.length >= round.preferenceCount;
  const canChoose = round.isOpen;
  const selectionOnly = project.selectionMode === 'SELECTION';
  const detail: [string, string | null][] = [
    ['Problem statement and objectives', project.problem],
    ['Expected output', project.expectedOutput],
    ['Skills that help', project.skills],
    ['Roles in the team', project.roles],
    ['Industry partner', project.industryPartner],
    ['Notes', project.notes],
  ];
  return (
    <article className={`flex flex-col rounded-2xl border p-5 ${pref ? 'border-blue-300 bg-white ring-1 ring-blue-100' : project.highlighted ? 'border-amber-300 bg-gradient-to-br from-amber-50/80 to-white ring-1 ring-amber-100' : 'border-gray-200 bg-white'}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-gray-900 px-1.5 py-0.5 text-[11px] font-bold text-white">{project.code}</span>
        {project.selectionMode === 'SELECTION' && (
          <span className="rounded-md bg-violet-600 px-1.5 py-0.5 text-[11px] font-bold text-white" title="Students are selected on merit; no teams">
            Selection on merit{project.seats ? ` · ${project.seats} seats` : ''}
          </span>
        )}
        {project.highlighted && (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
            <FiStar className="h-3 w-3" /> {project.highlightLabel || 'Highlighted'}
          </span>
        )}
        {domainsOf(project.domain).slice(0, 3).map((d) => (
          <span key={d} className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">{d}</span>
        ))}
          {pref && <span className="ml-auto rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">{selectionOnly ? `Applied · ${ordinal(pref.rank)} choice` : `Your ${ordinal(pref.rank)} choice`}</span>}
      </div>
      <h3 className="mt-2 font-bold leading-snug text-gray-900">{project.title}</h3>
      {project.problem && (
        <p className={`mt-2 whitespace-pre-line text-sm text-gray-600 ${open ? '' : 'line-clamp-3'}`}>{project.problem}</p>
      )}
      {open && (
        <dl className="mt-3 space-y-3">
          {detail.slice(1).filter(([, v]) => v).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">{k}</dt>
              <dd className="mt-0.5 whitespace-pre-line text-sm text-gray-700">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <button type="button" onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-800">
          {open ? <>Show less <FiChevronUp /></> : <>Read the brief <FiChevronDown /></>}
        </button>
        {canChoose && !pref && (
          <div className="ml-auto flex gap-2">
            {!selectionOnly && (
              <button type="button" className={ghost} disabled={busy || full} title={full ? 'You already have all your choices' : ''}
                onClick={() => onPropose(project)}><FiUsers className="h-4 w-4" /> Propose a team</button>
            )}
            <button type="button" className={primary} disabled={busy || full} title={full ? 'You already have all your choices' : ''}
              onClick={() => onAdd(project)}><FiPlus className="h-4 w-4" /> {selectionOnly ? 'Apply' : 'Choose'}</button>
          </div>
        )}
        {canChoose && pref && !pref.proposalId && !selectionOnly && (
          <button type="button" className={`${ghost} ml-auto`} disabled={busy} onClick={() => onPropose(project)}>
            <FiUsers className="h-4 w-4" /> Turn into a team
          </button>
        )}
      </div>
    </article>
  );
}

type Classmate = { id: string; name: string; registrationNumber: string; section: string; full: boolean };

function ProposeDialog({ roundId, teamSize, project, proposal, onClose, onDone }: {
  roundId: string; teamSize: number; project: Project; proposal?: StudentProposal;
  onClose: () => void; onDone: (d: StudentRound) => void;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Classmate[]>([]);
  const [picked, setPicked] = useState<Classmate[]>([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const already = new Set((proposal?.members || []).filter((m) => ['INVITED', 'ACCEPTED'].includes(m.status)).map((m) => m.id));
  const room = teamSize - 1 - already.size;

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      apiClient.get(`/projects/rounds/${roundId}/classmates`, { params: { q } })
        .then(({ data }) => setResults(data.students))
        .catch(() => setResults([]));
    }, 250);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [q, roundId]);

  const toggle = (c: Classmate) => {
    if (picked.some((p) => p.id === c.id)) setPicked(picked.filter((p) => p.id !== c.id));
    else if (picked.length < room) setPicked([...picked, c]);
    else toast.error(`A team is at most ${teamSize}`);
  };
  const send = async () => {
    setBusy(true);
    try {
      const ids = picked.map((p) => p.id);
      const { data } = proposal
        ? await apiClient.post(`/projects/proposals/${proposal.id}/invite`, { memberIds: ids })
        : await apiClient.post(`/projects/rounds/${roundId}/proposals`, { projectId: project.id, memberIds: ids });
      toast.success(picked.length === 1 ? 'Invitation sent' : 'Invitations sent');
      onDone(data);
    } catch (e) {
      toast.error(errorOf(e, 'Could not send'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="border-b border-gray-100 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-gray-900">{proposal ? 'Invite more classmates' : 'Propose a team'}</h3>
              <p className="mt-0.5 text-sm text-gray-500">{project.code} · {project.title}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><FiX className="h-5 w-5" /></button>
          </div>
          {!proposal && (
            <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-800">
              This project becomes one of your choices now. Each classmate gets an invitation; it counts as one of their choices when they accept.
            </p>
          )}
          {picked.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {picked.map((p) => (
                <button key={p.id} type="button" onClick={() => toggle(p)}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white">
                  {p.name} <FiX className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
          <div className="relative mt-3">
            <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or registration number"
              className="w-full rounded-xl border border-gray-200 py-2.5 pl-9 pr-3 text-sm focus:border-blue-400 focus:outline-none" />
          </div>
          <p className="mt-2 text-xs text-gray-400">You can invite {room - picked.length} more.</p>
        </div>
        <ul className="flex-1 divide-y divide-gray-100 overflow-y-auto">
          {results.filter((c) => !already.has(c.id)).map((c) => {
            const on = picked.some((p) => p.id === c.id);
            return (
              <li key={c.id}>
                <button type="button" onClick={() => toggle(c)} className={`flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-gray-50 ${on ? 'bg-blue-50/60' : ''}`}>
                  <span className={`flex h-5 w-5 flex-none items-center justify-center rounded border ${on ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300'}`}>
                    {on && <FiCheck className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{c.name}</span>
                    <span className="block text-xs text-gray-500">{c.registrationNumber}{c.section ? ` · ${c.section}` : ''}</span>
                  </span>
                  {c.full && <span className="flex-none text-[11px] text-amber-600">Has all choices</span>}
                </button>
              </li>
            );
          })}
          {!results.length && <li className="px-5 py-6 text-center text-sm text-gray-400">No classmate found</li>}
        </ul>
        <div className="flex justify-end gap-2 border-t border-gray-100 p-4">
          <button type="button" className={ghost} onClick={onClose}>Cancel</button>
          <button type="button" className={primary} disabled={busy || !picked.length} onClick={send}>
            {busy ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiUserPlus className="h-4 w-4" />}
            {proposal ? 'Send invitations' : 'Propose team'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProjectTitle({ project }: { project?: Project }) {
  const [open, setOpen] = useState(false);
  if (!project) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 block text-left text-xl font-bold text-gray-900 hover:text-blue-700 hover:underline">
        {project.code} · {project.title}
      </button>
      <p className="mt-0.5 text-xs font-medium text-blue-700">View full project details and files</p>
      {open && <ProjectDetail projectId={project.id} onClose={() => setOpen(false)} />}
    </>
  );
}

function SelectionCard({ selection, project }: { selection: NonNullable<StudentRound['selection']>; project?: Project }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-indigo-50 p-5 sm:p-6">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3 py-1 text-xs font-bold text-white"><FiAward className="h-3.5 w-3.5" /> You have been selected</span>
      <ProjectTitle project={project} />
      {project?.domain && <p className="mt-1 text-sm text-gray-500">{project.domain}</p>}
      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-gray-500">Selected students</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {selection.members.map((m) => (
          <li key={m.id} className="rounded-xl bg-white px-4 py-3">
            <p className="text-sm font-semibold text-gray-900">{m.name}</p>
            <p className="text-xs text-gray-500">{m.registrationNumber}</p>
            {m.email && <a href={`mailto:${m.email}`} className="text-xs text-blue-600 hover:underline">{m.email}</a>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function TeamCard({ team, project, rank }: { team: NonNullable<StudentRound['team']>; project?: Project; rank?: number }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white"><FiAward className="h-3.5 w-3.5" /> Team {team.number}</span>
        {team.board && <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">Board {team.board}</span>}
        {rank ? <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700">Your {ordinal(rank)} choice</span> : null}
      </div>
      <ProjectTitle project={project} />
      {project?.domain && <p className="mt-1 text-sm text-gray-500">{project.domain}</p>}
      {team.board && (team.boardFaculty?.length ?? 0) > 0 && (
        <div className="mt-4 rounded-xl border border-indigo-100 bg-white/70 px-4 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Your mentor board — Board {team.board}</h3>
          <p className="mt-0.5 text-xs text-gray-500">These faculty guide and review your team. You can meet them in person.</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {team.boardFaculty!.map((n) => (
              <li key={n} className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-900">{n}</li>
            ))}
          </ul>
        </div>
      )}
      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-gray-500">Your team</h3>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {team.members.map((m) => (
          <li key={m.id} className="rounded-xl bg-white px-4 py-3">
            <p className="text-sm font-semibold text-gray-900">{m.name}</p>
            <p className="text-xs text-gray-500">{m.registrationNumber}</p>
            {m.email && <a href={`mailto:${m.email}`} className="text-xs text-blue-600 hover:underline">{m.email}</a>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export type { MemberStatus };
