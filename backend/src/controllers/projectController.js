const { Op } = require('sequelize');
const {
  sequelize,
  ProjectRound,
  ProjectItem,
  ProjectPreference,
  ProjectProposal,
  ProjectProposalMember,
  ProjectTeam,
  ProjectTeamMember,
  ProjectSelection,
  ProjectRejection,
  ProjectBoardMember,
  AcademicSession,
  StudentSession,
  SessionSection,
  User,
} = require('../models');
const { matchTeams } = require('../utils/projectMatching');
const { evenBoards } = require('../utils/projectBoards');

// Admin, HOD and coordinator (aliased to ADMIN) run project rounds.
const canManage = (user) => ['ADMIN', 'HOD'].includes(user.role);
const STATUSES = ['DRAFT', 'OPEN', 'CLOSED', 'PUBLISHED'];
const fullName = (u) => (u ? `${u.firstName || ''} ${u.lastName || ''}`.replace(/\s+/g, ' ').trim() || u.email : '');
const text = (v, max = 20000) => {
  const s = v == null ? '' : String(v).replace(/\r\n/g, '\n').trim();
  return s ? s.slice(0, max) : null;
};
const int = (v, lo, hi, fallback = null) => {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
};
const json = (v, fallback) => {
  if (typeof v === 'string') { try { return JSON.parse(v); } catch { return fallback; } }
  return v || fallback;
};
const fail = (res, code, message) => res.status(code).json({ message });
const handle = (name, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error(`projects.${name} error:`, err);
    if (!res.headersSent) res.status(err.status || 500).json({ message: err.status ? err.message : 'Something went wrong' });
  }
};
const httpError = (status, message) => Object.assign(new Error(message), { status });

// Students never see who proposed a project. Imported text can still name
// the faculty member ("Proposed by Prof. X, …"): sentences in the notes that
// do are dropped, and the name is taken out of the other fields.
const EMPTY_NOTE = /^(none|nil|na|n\/a|-+|no|not applicable)\.?$/i;
function nameParts(facultyName) {
  return String(facultyName || '')
    .replace(/\b(dr|prof|professor|mr|mrs|ms)\b\.?/gi, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z]/gi, ''))
    .filter((w) => w.length > 2);
}
function scrubNotes(value, facultyName) {
  if (!value || EMPTY_NOTE.test(value.trim())) return null;
  const parts = nameParts(facultyName);
  const names = parts.length ? new RegExp(`\\b(${parts.join('|')})\\b`, 'i') : null;
  const kept = value.split(/(?<!\b(?:Dr|Prof|Mr|Mrs|Ms|St|No)\.)(?<=[.!?])\s+|\n+/i)
    .filter((line) => !(names && names.test(line)) && !/\b(proposed|submitted) by\b/i.test(line));
  const out = kept.join(' ').replace(/\s+/g, ' ').trim();
  return out || null;
}
function scrubName(value, facultyName) {
  if (!value) return value;
  const parts = nameParts(facultyName);
  if (!parts.length) return value;
  return value.replace(new RegExp(`\\b(dr|prof|professor)?\\.?\\s*(${parts.join('|')})(\\s+(${parts.join('|')}))*\\b`, 'gi'), 'the faculty mentor');
}

// Students can change their choices only while the round is open and the
// closing time (if any) has not passed.
const isOpen = (round) => round.status === 'OPEN' && (!round.closesAt || new Date(round.closesAt) > new Date());

// What a student sees of a project: no faculty name, email or mentor board.
const publicProject = (p) => ({
  id: p.id,
  code: p.code,
  title: p.title,
  domain: p.domain,
  problem: p.problem,
  expectedOutput: p.expectedOutput,
  industryPartner: p.industryPartner,
  roles: p.roles,
  skills: p.skills,
  notes: p.notes,
  highlighted: !!p.highlighted,
  highlightLabel: p.highlighted ? p.highlightLabel || null : null,
  selectionMode: p.selectionMode === 'SELECTION' ? 'SELECTION' : 'TEAM',
  seats: p.seats || null,
});
const isSelection = (p) => p && p.selectionMode === 'SELECTION';
const staffProject = (p) => ({
  ...publicProject(p),
  facultyName: p.facultyName,
  facultyEmail: p.facultyEmail,
  mentorBoard: p.mentorBoard,
  maxTeams: p.maxTeams,
  sortOrder: p.sortOrder,
  highlightLabel: p.highlightLabel || null,
});
const shapeRound = (r, sessionName) => ({
  id: r.id,
  academicSessionId: r.academicSessionId,
  sessionName: sessionName || '',
  title: r.title,
  instructions: r.instructions,
  status: r.status,
  teamSize: r.teamSize,
  minTeamSize: r.minTeamSize,
  preferenceCount: r.preferenceCount,
  teamsPerProject: r.teamsPerProject,
  balanceBoards: r.balanceBoards !== false,
  swapsOpen: !!r.swapsOpen,
  chatOpen: r.chatOpen !== false,
  rubric: json(r.rubric, []),
  closesAt: r.closesAt,
  matchedAt: r.matchedAt,
  matchSummary: json(r.matchSummary, null),
  publishedAt: r.publishedAt,
  isOpen: isOpen(r),
});

// Students currently onboarded in a session (withdrawn/inactive excluded).
async function cohort(sessionId) {
  const rows = await StudentSession.findAll({
    where: { academicSessionId: sessionId, status: 'ONBOARDED' },
    attributes: ['userId', 'sectionId'],
  });
  const sections = new Map((await SessionSection.findAll({ where: { academicSessionId: sessionId }, attributes: ['id', 'name'] }))
    .map((s) => [s.id, s.name]));
  const users = await User.findAll({
    where: { id: { [Op.in]: rows.map((r) => r.userId) }, status: 'ACTIVE', approvedRole: 'STUDENT' },
    attributes: ['id', 'firstName', 'lastName', 'email', 'registrationNumber'],
  });
  const sectionOf = new Map(rows.map((r) => [r.userId, sections.get(r.sectionId) || '']));
  return users.map((u) => ({
    id: u.id,
    name: fullName(u),
    email: u.email,
    registrationNumber: u.registrationNumber || '',
    section: sectionOf.get(u.id) || '',
  })).sort((a, b) => a.name.localeCompare(b.name));
}

async function loadRound(id) {
  const round = await ProjectRound.findByPk(id);
  if (!round) throw httpError(404, 'Project round not found');
  return round;
}

// The round, checked to be one this student belongs to and can see.
async function studentRound(req) {
  const round = await loadRound(req.params.id);
  const enrolled = await StudentSession.findOne({
    where: { userId: req.user.id, academicSessionId: round.academicSessionId, status: 'ONBOARDED' },
  });
  if (!enrolled || round.status === 'DRAFT') throw httpError(404, 'Project round not found');
  return round;
}
const requireOpen = (round) => {
  if (!isOpen(round)) throw httpError(400, 'Choices are closed for this round');
};

// Keep a student's ranks 1..n with no gaps, in their current order.
async function compactRanks(roundId, userId, t) {
  const rows = await ProjectPreference.findAll({ where: { roundId, userId }, order: [['rank', 'ASC'], ['createdAt', 'ASC']], transaction: t });
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].rank !== i + 1) await rows[i].update({ rank: i + 1 }, { transaction: t });
  }
  return rows;
}

// Accepted members + proposer of a proposal.
async function proposalPeople(proposal, t) {
  const members = await ProjectProposalMember.findAll({ where: { proposalId: proposal.id }, transaction: t });
  return members;
}

// Withdrawing a proposal: invitations are cancelled, and everyone who had
// accepted keeps the project as their own choice (just not as a team).
async function withdrawProposal(proposal, t) {
  await proposal.update({ status: 'WITHDRAWN' }, { transaction: t });
  await ProjectProposalMember.update(
    { status: 'CANCELLED', respondedAt: new Date() },
    { where: { proposalId: proposal.id, status: { [Op.in]: ['INVITED', 'ACCEPTED'] } }, transaction: t },
  );
  await ProjectPreference.update({ proposalId: null }, { where: { proposalId: proposal.id }, transaction: t });
}

// Switch a project between teams and staff selection. Refused when it would
// strand people: published teams on it, or students already selected for it.
// Team proposals for a project that becomes selection-only are withdrawn;
// everyone keeps the project as their own choice (now an application).
async function setMode(project, mode, t) {
  const next = mode === 'SELECTION' ? 'SELECTION' : 'TEAM';
  if ((project.selectionMode || 'TEAM') === next) return;
  if (next === 'SELECTION') {
    // Draft teams already on the project stay until teams are made again
    // (the Teams tab says so); published teams cannot be pulled from under
    // students.
    const round = await ProjectRound.findByPk(project.roundId, { transaction: t });
    if (round && round.status === 'PUBLISHED') throw httpError(400, 'Unpublish the teams before changing how this project is filled');
    const proposals = await ProjectProposal.findAll({ where: { projectId: project.id, status: 'ACTIVE' }, transaction: t });
    for (const p of proposals) await withdrawProposal(p, t);
  } else {
    const picked = await ProjectSelection.count({ where: { projectId: project.id }, transaction: t });
    if (picked) throw httpError(400, `${project.code} has selected students — take them off its list first`);
  }
  await project.update({ selectionMode: next }, { transaction: t });
}

// The team a student should go into when nobody chose one: a team with room
// on their best-ranked team project, otherwise the emptiest team that is not
// a team of non-responders.
async function bestTeamFor(round, userId, t) {
  const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, transaction: t });
  const members = await ProjectTeamMember.findAll({ where: { roundId: round.id }, transaction: t });
  const size = (team) => members.filter((m) => m.teamId === team.id && m.userId !== userId).length;
  const open = teams.filter((team) => size(team) < round.teamSize);
  const prefs = await ProjectPreference.findAll({ where: { roundId: round.id, userId }, order: [['rank', 'ASC']], transaction: t });
  for (const p of prefs) {
    const hit = open.filter((team) => team.projectId === p.projectId).sort((a, b) => size(b) - size(a))[0];
    if (hit) return hit;
  }
  const pool = open.filter((team) => team.kind !== 'NON_RESPONDER');
  return (pool.length ? pool : open).sort((a, b) => size(a) - size(b) || a.number - b.number)[0] || null;
}

const projectController = {
  // ───────────────────────────── Staff ─────────────────────────────

  listRounds: handle('listRounds', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const rounds = await ProjectRound.findAll({ order: [['createdAt', 'DESC']] });
    const sessions = await AcademicSession.findAll({ attributes: ['id', 'name', 'isActive', 'startDate'], order: [['isActive', 'DESC'], ['startDate', 'DESC']] });
    const nameOf = new Map(sessions.map((s) => [s.id, s.name]));
    const counts = await ProjectItem.findAll({
      attributes: ['roundId', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
      group: ['roundId'],
      raw: true,
    });
    const countOf = new Map(counts.map((c) => [c.roundId, Number(c.n)]));
    res.json({
      rounds: rounds.map((r) => ({ ...shapeRound(r, nameOf.get(r.academicSessionId)), projectCount: countOf.get(r.id) || 0 })),
      sessions: sessions.map((s) => ({ id: s.id, name: s.name, isActive: !!s.isActive })),
    });
  }),

  createRound: handle('createRound', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const b = req.body || {};
    const session = await AcademicSession.findByPk(b.academicSessionId);
    if (!session) return fail(res, 400, 'Choose a session');
    const title = text(b.title, 200);
    if (!title) return fail(res, 400, 'Give the round a title');
    const teamSize = int(b.teamSize, 2, 10, 5);
    const round = await ProjectRound.create({
      academicSessionId: session.id,
      title,
      instructions: text(b.instructions, 5000),
      teamSize,
      minTeamSize: int(b.minTeamSize, 1, teamSize, Math.min(3, teamSize)),
      preferenceCount: int(b.preferenceCount, 1, 10, 3),
      teamsPerProject: int(b.teamsPerProject, 1, 100, null),
      balanceBoards: b.balanceBoards !== false,
      closesAt: b.closesAt ? new Date(b.closesAt) : null,
      createdBy: req.user.id,
    });
    res.status(201).json({ round: shapeRound(round, session.name) });
  }),

  updateRound: handle('updateRound', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const b = req.body || {};
    const patch = {};
    if ('title' in b) {
      patch.title = text(b.title, 200);
      if (!patch.title) return fail(res, 400, 'Give the round a title');
    }
    if ('instructions' in b) patch.instructions = text(b.instructions, 5000);
    if ('closesAt' in b) patch.closesAt = b.closesAt ? new Date(b.closesAt) : null;
    if ('teamsPerProject' in b) patch.teamsPerProject = int(b.teamsPerProject, 1, 100, null);
    if ('balanceBoards' in b) patch.balanceBoards = !!b.balanceBoards;
    if ('swapsOpen' in b) patch.swapsOpen = !!b.swapsOpen;
    if ('chatOpen' in b) patch.chatOpen = !!b.chatOpen;
    const sizesChange = ['teamSize', 'minTeamSize', 'preferenceCount'].some((k) => k in b);
    if (sizesChange) {
      const prefs = await ProjectPreference.count({ where: { roundId: round.id } });
      const teamSize = int(b.teamSize, 2, 10, round.teamSize);
      const preferenceCount = int(b.preferenceCount, 1, 10, round.preferenceCount);
      if (prefs && (teamSize < round.teamSize || preferenceCount < round.preferenceCount)) {
        return fail(res, 400, 'Students have already chosen — the team size and number of preferences can only go up now');
      }
      patch.teamSize = teamSize;
      patch.preferenceCount = preferenceCount;
      patch.minTeamSize = int(b.minTeamSize, 1, teamSize, Math.min(round.minTeamSize, teamSize));
    }
    if ('status' in b) {
      if (!STATUSES.includes(b.status)) return fail(res, 400, 'Unknown status');
      if (b.status === 'PUBLISHED') {
        const teams = await ProjectTeam.count({ where: { roundId: round.id } });
        if (!teams) return fail(res, 400, 'Make the teams before publishing them');
        patch.publishedAt = new Date();
      }
      if (b.status === 'OPEN') {
        const projects = await ProjectItem.count({ where: { roundId: round.id } });
        if (!projects) return fail(res, 400, 'Add projects before opening the round');
        if (round.status === 'PUBLISHED') return fail(res, 400, 'Unpublish the teams before reopening');
        // Reopening after the closing time has passed would close again at once.
        if (round.closesAt && new Date(round.closesAt) <= new Date() && !('closesAt' in b)) patch.closesAt = null;
      }
      patch.status = b.status;
    }
    await round.update(patch);
    const session = await AcademicSession.findByPk(round.academicSessionId, { attributes: ['name'] });
    res.json({ round: shapeRound(round, session?.name) });
  }),

  // A round can be deleted only while nothing depends on it.
  deleteRound: handle('deleteRound', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const prefs = await ProjectPreference.count({ where: { roundId: round.id } });
    const teams = await ProjectTeam.count({ where: { roundId: round.id } });
    if (prefs || teams) return fail(res, 400, 'Students have already chosen in this round, so it cannot be deleted');
    await sequelize.transaction(async (t) => {
      await ProjectItem.destroy({ where: { roundId: round.id }, transaction: t });
      await round.destroy({ transaction: t });
    });
    res.json({ message: 'Round deleted' });
  }),

  // Everything staff need on one screen.
  manageRound: handle('manageRound', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const session = await AcademicSession.findByPk(round.academicSessionId, { attributes: ['name'] });
    const projects = await ProjectItem.findAll({ where: { roundId: round.id }, order: [['sortOrder', 'ASC'], ['createdAt', 'ASC']] });
    const students = await cohort(round.academicSessionId);
    const inCohort = new Set(students.map((s) => s.id));
    const prefs = await ProjectPreference.findAll({ where: { roundId: round.id }, order: [['rank', 'ASC']] });
    const proposals = await ProjectProposal.findAll({ where: { roundId: round.id, status: 'ACTIVE' }, order: [['createdAt', 'ASC']] });
    const members = await ProjectProposalMember.findAll({ where: { roundId: round.id, proposalId: { [Op.in]: proposals.map((p) => p.id) } } });
    const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, order: [['number', 'ASC']] });
    const teamMembers = await ProjectTeamMember.findAll({ where: { roundId: round.id } });
    const selections = await ProjectSelection.findAll({ where: { roundId: round.id }, order: [['createdAt', 'ASC']] });
    const rejections = await ProjectRejection.findAll({ where: { roundId: round.id } });

    // People outside the cohort (withdrawn since) can still appear in old
    // choices; name them too so nothing shows as a bare id.
    const known = new Map(students.map((s) => [s.id, s]));
    const strays = [...new Set([...prefs.map((p) => p.userId), ...teamMembers.map((m) => m.userId), ...proposals.map((p) => p.proposerId), ...selections.map((x) => x.userId)])]
      .filter((id) => !known.has(id));
    if (strays.length) {
      const users = await User.findAll({ where: { id: { [Op.in]: strays } }, attributes: ['id', 'firstName', 'lastName', 'email', 'registrationNumber'] });
      for (const u of users) known.set(u.id, { id: u.id, name: fullName(u), email: u.email, registrationNumber: u.registrationNumber || '', section: '', withdrawn: true });
    }

    const demand = {};
    for (const p of prefs) {
      if (!inCohort.has(p.userId)) continue;
      demand[p.projectId] = demand[p.projectId] || { 1: 0, 2: 0, 3: 0, total: 0 };
      if (p.rank <= 3) demand[p.projectId][p.rank] += 1;
      demand[p.projectId].total += 1;
    }
    const prefsOf = {};
    for (const p of prefs) (prefsOf[p.userId] = prefsOf[p.userId] || []).push({ projectId: p.projectId, rank: p.rank, proposalId: p.proposalId });

    res.json({
      round: shapeRound(round, session?.name),
      projects: projects.map((p) => ({ ...staffProject(p), demand: demand[p.id] || { 1: 0, 2: 0, 3: 0, total: 0 } })),
      students: students.map((s) => ({ ...s, preferences: prefsOf[s.id] || [] })),
      people: Object.fromEntries([...known.values()].map((s) => [s.id, s])),
      proposals: proposals.map((p) => ({
        id: p.id,
        projectId: p.projectId,
        proposerId: p.proposerId,
        createdAt: p.createdAt,
        members: members.filter((m) => m.proposalId === p.id).map((m) => ({ userId: m.userId, status: m.status })),
      })),
      selections: selections.map((x) => ({ projectId: x.projectId, userId: x.userId, createdAt: x.createdAt })),
      rejections: rejections.map((x) => ({ projectId: x.projectId, userId: x.userId })),
      teams: teams.map((t) => ({
        id: t.id,
        projectId: t.projectId,
        number: t.number,
        kind: t.kind,
        board: t.board || null,
        members: teamMembers.filter((m) => m.teamId === t.id).map((m) => ({ userId: m.userId, matchedRank: m.matchedRank, proposalId: m.proposalId })),
      })),
    });
  }),

  saveProject: handle('saveProject', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const b = req.body || {};
    const existing = req.params.projectId ? await ProjectItem.findByPk(req.params.projectId) : null;
    if (req.params.projectId && !existing) return fail(res, 404, 'Project not found');
    // Quick changes from the list: the highlight, or how students are placed.
    const QUICK = ['highlighted', 'highlightLabel', 'selectionMode', 'seats'];
    const keys = Object.keys(b);
    if (existing && keys.length && keys.every((k) => QUICK.includes(k))) {
      const patch = {};
      if ('highlighted' in b) patch.highlighted = !!b.highlighted;
      if ('highlightLabel' in b) patch.highlightLabel = text(b.highlightLabel, 60);
      if ('seats' in b) patch.seats = int(b.seats, 1, 500, null);
      await sequelize.transaction(async (t) => {
        if ('selectionMode' in b) await setMode(existing, b.selectionMode, t);
        await existing.update(patch, { transaction: t });
      });
      return res.json({ project: staffProject(existing) });
    }
    const round = await loadRound(existing ? existing.roundId : req.params.id);
    const fields = {
      code: text(b.code, 16),
      title: text(b.title, 500),
      domain: text(b.domain, 120),
      problem: text(b.problem),
      expectedOutput: text(b.expectedOutput),
      industryPartner: text(b.industryPartner, 2000),
      roles: text(b.roles),
      skills: text(b.skills, 2000),
      notes: text(b.notes),
      facultyName: text(b.facultyName, 200),
      facultyEmail: text(b.facultyEmail, 200),
      mentorBoard: text(b.mentorBoard, 60),
      maxTeams: int(b.maxTeams, 1, 100, null),
      highlighted: !!b.highlighted,
      highlightLabel: text(b.highlightLabel, 60),
      seats: int(b.seats, 1, 500, null),
    };
    if (!fields.title) return fail(res, 400, 'A project needs a title');
    if (existing) {
      await sequelize.transaction(async (t) => {
        if ('selectionMode' in b) await setMode(existing, b.selectionMode, t);
        await existing.update(fields, { transaction: t });
      });
      return res.json({ project: staffProject(existing) });
    }
    fields.selectionMode = b.selectionMode === 'SELECTION' ? 'SELECTION' : 'TEAM';
    const count = await ProjectItem.count({ where: { roundId: round.id } });
    const project = await ProjectItem.create({
      ...fields,
      roundId: round.id,
      code: fields.code || `P${String(count + 1).padStart(2, '0')}`,
      sortOrder: count + 1,
    });
    res.status(201).json({ project: staffProject(project) });
  }),

  // Bulk add from the faculty submission sheet (parsed in the browser).
  importProjects: handle('importProjects', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const rows = Array.isArray(req.body?.projects) ? req.body.projects.slice(0, 500) : [];
    const clean = rows.map((b) => ({
      title: text(b.title, 500),
      domain: text(b.domain, 120),
      problem: text(b.problem),
      expectedOutput: text(b.expectedOutput),
      industryPartner: text(b.industryPartner, 2000),
      roles: text(b.roles),
      skills: text(b.skills, 2000),
      notes: text(b.notes),
      facultyName: text(b.facultyName, 200),
      facultyEmail: text(b.facultyEmail, 200),
      mentorBoard: text(b.mentorBoard, 60),
    })).filter((p) => p.title).map((p) => ({
      ...p,
      notes: scrubNotes(p.notes, p.facultyName),
      problem: scrubName(p.problem, p.facultyName),
      expectedOutput: scrubName(p.expectedOutput, p.facultyName),
      roles: scrubName(p.roles, p.facultyName),
      industryPartner: p.industryPartner && EMPTY_NOTE.test(p.industryPartner) ? null : p.industryPartner,
    }));
    if (!clean.length) return fail(res, 400, 'No projects with a title were found in the file');
    // Skip ones already in the round (same title), so importing twice is harmless.
    const existing = await ProjectItem.findAll({ where: { roundId: round.id }, attributes: ['title'] });
    const have = new Set(existing.map((p) => p.title.toLowerCase().replace(/\s+/g, ' ')));
    let n = existing.length;
    const created = [];
    await sequelize.transaction(async (t) => {
      for (const p of clean) {
        const key = p.title.toLowerCase().replace(/\s+/g, ' ');
        if (have.has(key)) continue;
        have.add(key);
        n += 1;
        created.push(await ProjectItem.create({ ...p, roundId: round.id, code: `P${String(n).padStart(2, '0')}`, sortOrder: n }, { transaction: t }));
      }
    });
    res.json({ added: created.length, skipped: clean.length - created.length });
  }),

  // Switch every project of one mentor board between teams and staff selection.
  setBoardMode: handle('setBoardMode', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const board = String(req.body?.board || '').trim().toLowerCase();
    const mode = req.body?.selectionMode === 'SELECTION' ? 'SELECTION' : 'TEAM';
    const projects = (await ProjectItem.findAll({ where: { roundId: round.id } }))
      .filter((p) => String(p.mentorBoard || '').trim().toLowerCase() === board);
    if (!projects.length) return fail(res, 400, 'No project has that mentor board');
    await sequelize.transaction(async (t) => {
      for (const p of projects) await setMode(p, mode, t);
    });
    res.json({ changed: projects.length });
  }),

  // Move whole projects between mentor boards so each board looks after
  // about the same number of teams. Without apply it only shows the moves.
  evenOutBoards: handle('evenOutBoards', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const projects = await ProjectItem.findAll({ where: { roundId: round.id } });
    const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, attributes: ['projectId'] });
    if (!teams.length) return fail(res, 400, 'Make teams first');
    const count = (id) => teams.filter((t) => t.projectId === id).length;
    const plan = evenBoards(projects
      .filter((p) => !isSelection(p))
      .map((p) => ({ id: p.id, code: p.code, board: text(p.mentorBoard, 60), teams: count(p.id) })));
    if (req.body?.apply && plan.moves.length) {
      await sequelize.transaction(async (t) => {
        for (const m of plan.moves) await ProjectItem.update({ mentorBoard: m.to }, { where: { id: m.projectId, roundId: round.id }, transaction: t });
      });
    }
    res.json({ ...plan, applied: !!req.body?.apply });
  }),

  // Staff pick a student for a selection project. A student can hold one
  // selection; picking them takes them out of any team they were in.
  selectStudent: handle('selectStudent', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    if (!['OPEN', 'CLOSED'].includes(round.status)) return fail(res, 400, round.status === 'PUBLISHED' ? 'Unpublish to change selections' : 'Open the round first');
    const project = await ProjectItem.findOne({ where: { id: req.body?.projectId, roundId: round.id } });
    if (!isSelection(project)) return fail(res, 400, 'That project is not a selection project');
    const userId = String(req.body?.userId || '');
    const students = await cohort(round.academicSessionId);
    if (!students.some((s) => s.id === userId)) return fail(res, 400, 'That student is not in this session');
    const notes = [];
    await sequelize.transaction(async (t) => {
      const taken = await ProjectSelection.count({ where: { roundId: round.id, projectId: project.id }, transaction: t });
      const mine = await ProjectSelection.findOne({ where: { roundId: round.id, userId }, transaction: t, lock: t.LOCK.UPDATE });
      if (mine && mine.projectId === project.id) throw httpError(400, 'Already selected for this project');
      if (project.seats && taken >= project.seats) throw httpError(400, `All ${project.seats} seats on ${project.code} are filled — remove someone first`);
      if (mine) {
        const from = await ProjectItem.findByPk(mine.projectId, { transaction: t });
        notes.push(`moved from ${from?.code || 'another project'}`);
        await mine.update({ projectId: project.id, selectedBy: req.user.id }, { transaction: t });
      } else {
        await ProjectSelection.create({ roundId: round.id, projectId: project.id, userId, selectedBy: req.user.id }, { transaction: t });
      }
      await ProjectRejection.destroy({ where: { projectId: project.id, userId }, transaction: t });
      const membership = await ProjectTeamMember.findOne({ where: { roundId: round.id, userId }, transaction: t });
      if (membership) {
        const team = await ProjectTeam.findByPk(membership.teamId, { transaction: t });
        notes.push(`taken out of Team ${team?.number}`);
        await membership.destroy({ transaction: t });
      }
    });
    res.json({ message: `Selected${notes.length ? ` (${notes.join('; ')})` : ''}` });
  }),

  // Turn an applicant down for a selection project (or undo that). Staff
  // only — students are not told; they are teamed like anyone not selected.
  rejectApplicant: handle('rejectApplicant', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    if (!['OPEN', 'CLOSED'].includes(round.status)) return fail(res, 400, 'Unpublish to change selections');
    const project = await ProjectItem.findOne({ where: { id: req.body?.projectId, roundId: round.id } });
    if (!isSelection(project)) return fail(res, 400, 'That project is not a selection project');
    const userId = String(req.body?.userId || '');
    if (req.body?.undo) {
      await ProjectRejection.destroy({ where: { projectId: project.id, userId } });
      return res.json({ message: 'Back in the applicants' });
    }
    if (await ProjectSelection.count({ where: { projectId: project.id, userId } })) return fail(res, 400, 'This student is selected — remove them from the list first');
    const students = await cohort(round.academicSessionId);
    if (!students.some((s) => s.id === userId)) return fail(res, 400, 'That student is not in this session');
    await ProjectRejection.findOrCreate({ where: { projectId: project.id, userId }, defaults: { roundId: round.id, rejectedBy: req.user.id } });
    res.json({ message: `Rejected for ${project.code}` });
  }),

  // Taking a student off a selection list. Once teams exist they must go
  // into one: a team staff choose, or 'auto' — the best team with room.
  unselectStudent: handle('unselectStudent', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    if (!['OPEN', 'CLOSED'].includes(round.status)) return fail(res, 400, 'Unpublish to change selections');
    const userId = String(req.body?.userId || '');
    const target = req.body?.teamId || null;
    const selection = await ProjectSelection.findOne({ where: { roundId: round.id, userId } });
    if (!selection) return fail(res, 404, 'That student is not selected');
    const teamCount = await ProjectTeam.count({ where: { roundId: round.id } });
    if (teamCount && !target) return fail(res, 400, 'Teams have been made — choose a team for this student');
    let placed = null;
    await sequelize.transaction(async (t) => {
      await selection.destroy({ transaction: t });
      if (!teamCount) return;
      let team;
      if (target === 'auto') team = await bestTeamFor(round, userId, t);
      else team = await ProjectTeam.findOne({ where: { id: target, roundId: round.id }, transaction: t });
      if (!team) throw httpError(400, target === 'auto' ? 'Every team is full — choose a team for this student' : 'Team not found');
      const pref = await ProjectPreference.findOne({ where: { roundId: round.id, userId, projectId: team.projectId }, transaction: t });
      await ProjectTeamMember.destroy({ where: { roundId: round.id, userId }, transaction: t });
      await ProjectTeamMember.create({ teamId: team.id, roundId: round.id, userId, matchedRank: pref ? pref.rank : 0, proposalId: null }, { transaction: t });
      placed = team.number;
    });
    res.json({ message: placed ? `Removed and put in Team ${placed}` : 'Removed from the list' });
  }),

  deleteProject: handle('deleteProject', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const project = await ProjectItem.findByPk(req.params.projectId);
    if (!project) return fail(res, 404, 'Project not found');
    const used = await ProjectPreference.count({ where: { projectId: project.id } })
      + await ProjectTeam.count({ where: { projectId: project.id } })
      + await ProjectProposal.count({ where: { projectId: project.id, status: 'ACTIVE' } })
      + await ProjectSelection.count({ where: { projectId: project.id } });
    if (used) return fail(res, 400, 'Students have already chosen this project, so it cannot be removed');
    await ProjectRejection.destroy({ where: { projectId: project.id } });
    await project.destroy();
    res.json({ message: 'Project removed' });
  }),

  // Work out teams from the choices and save them as a draft, replacing any
  // earlier draft. Students see nothing until the round is published.
  runMatching: handle('runMatching', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    if (round.status === 'PUBLISHED') return fail(res, 400, 'Unpublish the teams before matching again');
    if (round.status !== 'CLOSED') return fail(res, 400, 'Close the round to students before making teams');
    const students = await cohort(round.academicSessionId);
    // Students staff selected for a selection project are not teamed.
    const selected = new Set((await ProjectSelection.findAll({ where: { roundId: round.id }, attributes: ['userId'] })).map((x) => x.userId));
    const ids = new Set(students.map((s) => s.id).filter((id) => !selected.has(id)));
    const projects = (await ProjectItem.findAll({ where: { roundId: round.id }, order: [['sortOrder', 'ASC']] }))
      .filter((p) => !isSelection(p));
    if (!projects.length) return fail(res, 400, 'There are no team projects in this round');
    const prefs = await ProjectPreference.findAll({ where: { roundId: round.id } });
    const proposals = await ProjectProposal.findAll({ where: { roundId: round.id, status: 'ACTIVE' } });
    const accepted = await ProjectProposalMember.findAll({ where: { roundId: round.id, status: 'ACCEPTED' } });

    const prefMap = {};
    for (const p of prefs) if (ids.has(p.userId)) (prefMap[p.userId] = prefMap[p.userId] || []).push(p.get({ plain: true }));
    const { teams, summary } = matchTeams({
      students: [...ids],
      prefs: prefMap,
      // Anyone who chose anything counts as having responded — including a
      // student whose only choices were selection projects they did not get.
      responded: Object.keys(prefMap),
      balanceBoards: round.balanceBoards !== false,
      proposals: proposals.map((p) => ({
        id: p.id,
        projectId: p.projectId,
        members: [p.proposerId, ...accepted.filter((m) => m.proposalId === p.id).map((m) => m.userId)],
      })),
      projects: projects.map((p) => ({ id: p.id, domain: p.domain, board: p.mentorBoard, maxTeams: p.maxTeams })),
      teamSize: round.teamSize,
      minTeamSize: round.minTeamSize,
      teamsPerProject: round.teamsPerProject,
    });

    summary.selected = selected.size;
    const sortIndex = new Map(projects.map((p, i) => [p.id, i]));
    teams.sort((a, b) => sortIndex.get(a.projectId) - sortIndex.get(b.projectId)
      || (a.kind === b.kind ? 0 : a.kind === 'MATCHED' ? -1 : 1));
    await sequelize.transaction(async (t) => {
      await ProjectTeamMember.destroy({ where: { roundId: round.id }, transaction: t });
      await ProjectTeam.destroy({ where: { roundId: round.id }, transaction: t });
      let number = 0;
      for (const team of teams) {
        number += 1;
        const row = await ProjectTeam.create({ roundId: round.id, projectId: team.projectId, number, kind: team.kind }, { transaction: t });
        await ProjectTeamMember.bulkCreate(team.members.map((m) => ({
          teamId: row.id, roundId: round.id, userId: m.userId, matchedRank: m.matchedRank, proposalId: m.proposalId,
        })), { transaction: t });
      }
      await round.update({ matchedAt: new Date(), matchSummary: summary }, { transaction: t });
    });
    res.json({ summary });
  }),

  // Hand edits after matching: move one student into a team (or out of all).
  moveStudent: handle('moveStudent', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const { userId, teamId } = req.body || {};
    if (!userId) return fail(res, 400, 'Choose a student');
    let team = null;
    if (teamId) {
      team = await ProjectTeam.findOne({ where: { id: teamId, roundId: round.id } });
      if (!team) return fail(res, 404, 'Team not found');
    }
    const wasSelected = team ? await ProjectSelection.findOne({ where: { roundId: round.id, userId } }) : null;
    await sequelize.transaction(async (t) => {
      if (wasSelected) await wasSelected.destroy({ transaction: t });
      await ProjectTeamMember.destroy({ where: { roundId: round.id, userId }, transaction: t });
      if (team) {
        const pref = await ProjectPreference.findOne({ where: { roundId: round.id, userId, projectId: team.projectId }, transaction: t });
        await ProjectTeamMember.create({ teamId: team.id, roundId: round.id, userId, matchedRank: pref ? pref.rank : 0, proposalId: pref ? pref.proposalId : null }, { transaction: t });
      }
    });
    res.json({ message: team ? (wasSelected ? 'Moved — and taken off their selection list' : 'Moved') : 'Taken out of their team' });
  }),

  createTeam: handle('createTeam', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const project = await ProjectItem.findOne({ where: { id: req.body?.projectId, roundId: round.id } });
    if (!project) return fail(res, 400, 'Choose a project');
    if (isSelection(project)) return fail(res, 400, 'That project is filled by selection, not teams');
    const last = await ProjectTeam.max('number', { where: { roundId: round.id } });
    const team = await ProjectTeam.create({ roundId: round.id, projectId: project.id, number: (last || 0) + 1, kind: 'MANUAL' });
    res.status(201).json({ team: { id: team.id, projectId: team.projectId, number: team.number, kind: team.kind, members: [] } });
  }),

  updateTeam: handle('updateTeam', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const team = await ProjectTeam.findByPk(req.params.teamId);
    if (!team) return fail(res, 404, 'Team not found');
    const project = await ProjectItem.findOne({ where: { id: req.body?.projectId, roundId: team.roundId } });
    if (!project) return fail(res, 400, 'Choose a project');
    if (isSelection(project)) return fail(res, 400, 'That project is filled by selection, not teams');
    await sequelize.transaction(async (t) => {
      await team.update({ projectId: project.id }, { transaction: t });
      const members = await ProjectTeamMember.findAll({ where: { teamId: team.id }, transaction: t });
      for (const m of members) {
        const pref = await ProjectPreference.findOne({ where: { roundId: team.roundId, userId: m.userId, projectId: project.id }, transaction: t });
        await m.update({ matchedRank: pref ? pref.rank : 0 }, { transaction: t });
      }
    });
    res.json({ message: 'Project changed' });
  }),

  deleteTeam: handle('deleteTeam', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const team = await ProjectTeam.findByPk(req.params.teamId);
    if (!team) return fail(res, 404, 'Team not found');
    const n = await ProjectTeamMember.count({ where: { teamId: team.id } });
    if (n) return fail(res, 400, 'Move the students out of this team first');
    await team.destroy();
    res.json({ message: 'Team removed' });
  }),

  // ──────────────────────────── Students ────────────────────────────

  // The student's rounds, newest first, with everything their screen needs.
  myRounds: handle('myRounds', async (req, res) => {
    const enrolments = await StudentSession.findAll({ where: { userId: req.user.id, status: 'ONBOARDED' }, attributes: ['academicSessionId'] });
    const sessionIds = enrolments.map((e) => e.academicSessionId);
    const rounds = await ProjectRound.findAll({
      where: { academicSessionId: { [Op.in]: sessionIds }, status: { [Op.ne]: 'DRAFT' } },
      order: [['createdAt', 'DESC']],
    });
    const out = [];
    for (const round of rounds) out.push(await studentView(round, req.user.id));
    res.json({ rounds: out });
  }),

  // Classmates to invite: name, registration number and section only.
  classmates: handle('classmates', async (req, res) => {
    const round = await studentRound(req);
    const q = String(req.query.q || '').trim().toLowerCase();
    const students = (await cohort(round.academicSessionId)).filter((s) => s.id !== req.user.id);
    const hits = q
      ? students.filter((s) => s.name.toLowerCase().includes(q) || s.registrationNumber.toLowerCase().includes(q))
      : students;
    const ids = hits.slice(0, 30).map((s) => s.id);
    const counts = await ProjectPreference.findAll({
      where: { roundId: round.id, userId: { [Op.in]: ids } },
      attributes: ['userId', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
      group: ['userId'],
      raw: true,
    });
    const countOf = new Map(counts.map((c) => [c.userId, Number(c.n)]));
    res.json({
      students: hits.slice(0, 30).map((s) => ({
        id: s.id,
        name: s.name,
        registrationNumber: s.registrationNumber,
        section: s.section,
        full: (countOf.get(s.id) || 0) >= round.preferenceCount,
      })),
    });
  }),

  addPreference: handle('addPreference', async (req, res) => {
    const round = await studentRound(req);
    requireOpen(round);
    const project = await ProjectItem.findOne({ where: { id: req.body?.projectId, roundId: round.id } });
    if (!project) return fail(res, 404, 'Project not found');
    await sequelize.transaction(async (t) => {
      const mine = await ProjectPreference.findAll({ where: { roundId: round.id, userId: req.user.id }, transaction: t, lock: t.LOCK.UPDATE });
      if (mine.some((p) => p.projectId === project.id)) throw httpError(400, 'This project is already one of your choices');
      if (mine.length >= round.preferenceCount) throw httpError(400, `You already have ${round.preferenceCount} choices — remove one first`);
      await ProjectPreference.create({ roundId: round.id, userId: req.user.id, projectId: project.id, rank: mine.length + 1 }, { transaction: t });
    });
    res.json(await studentView(round, req.user.id));
  }),

  // Removing a choice that came from a team proposal leaves that team; for
  // the proposer it withdraws the proposal.
  removePreference: handle('removePreference', async (req, res) => {
    const round = await studentRound(req);
    requireOpen(round);
    await sequelize.transaction(async (t) => {
      const pref = await ProjectPreference.findOne({ where: { roundId: round.id, userId: req.user.id, projectId: req.params.projectId }, transaction: t });
      if (!pref) throw httpError(404, 'That is not one of your choices');
      if (pref.proposalId) {
        const proposal = await ProjectProposal.findByPk(pref.proposalId, { transaction: t });
        if (proposal && proposal.status === 'ACTIVE') {
          if (proposal.proposerId === req.user.id) await withdrawProposal(proposal, t);
          else {
            await ProjectProposalMember.update({ status: 'LEFT', respondedAt: new Date() },
              { where: { proposalId: proposal.id, userId: req.user.id }, transaction: t });
          }
        }
      }
      await ProjectPreference.destroy({ where: { id: pref.id }, transaction: t });
      await compactRanks(round.id, req.user.id, t);
    });
    res.json(await studentView(round, req.user.id));
  }),

  reorderPreferences: handle('reorderPreferences', async (req, res) => {
    const round = await studentRound(req);
    requireOpen(round);
    const orderIds = Array.isArray(req.body?.projectIds) ? req.body.projectIds.map(String) : [];
    await sequelize.transaction(async (t) => {
      const mine = await ProjectPreference.findAll({ where: { roundId: round.id, userId: req.user.id }, transaction: t });
      if (orderIds.length !== mine.length || !mine.every((p) => orderIds.includes(p.projectId))) {
        throw httpError(400, 'Your choices changed — reload the page');
      }
      for (const p of mine) await p.update({ rank: orderIds.indexOf(p.projectId) + 1 }, { transaction: t });
    });
    res.json(await studentView(round, req.user.id));
  }),

  // Propose a team for a project: it becomes one of the proposer's choices
  // straight away, and one of each classmate's when they accept.
  propose: handle('propose', async (req, res) => {
    const round = await studentRound(req);
    requireOpen(round);
    const project = await ProjectItem.findOne({ where: { id: req.body?.projectId, roundId: round.id } });
    if (!project) return fail(res, 404, 'Project not found');
    if (isSelection(project)) return fail(res, 400, 'Students for this project are selected on merit — apply on your own instead');
    const invitees = [...new Set((Array.isArray(req.body?.memberIds) ? req.body.memberIds : []).map(String))].filter((id) => id !== req.user.id);
    if (!invitees.length) return fail(res, 400, 'Invite at least one classmate');
    if (invitees.length > round.teamSize - 1) return fail(res, 400, `A team is at most ${round.teamSize}, so invite up to ${round.teamSize - 1} classmates`);
    const classmates = new Set((await cohort(round.academicSessionId)).map((s) => s.id));
    if (!invitees.every((id) => classmates.has(id))) return fail(res, 400, 'You can only invite classmates in your session');

    await sequelize.transaction(async (t) => {
      const mine = await ProjectPreference.findAll({ where: { roundId: round.id, userId: req.user.id }, transaction: t, lock: t.LOCK.UPDATE });
      const existing = mine.find((p) => p.projectId === project.id);
      if (existing && existing.proposalId) {
        const other = await ProjectProposal.findByPk(existing.proposalId, { transaction: t });
        if (other && other.status === 'ACTIVE') throw httpError(400, 'You are already in a proposed team for this project — leave it first, or invite more classmates to it');
      }
      if (!existing && mine.length >= round.preferenceCount) throw httpError(400, `You already have ${round.preferenceCount} choices — remove one to propose a team`);
      const proposal = await ProjectProposal.create({ roundId: round.id, projectId: project.id, proposerId: req.user.id }, { transaction: t });
      await ProjectProposalMember.bulkCreate(invitees.map((userId) => ({ proposalId: proposal.id, roundId: round.id, userId })), { transaction: t });
      if (existing) await existing.update({ proposalId: proposal.id }, { transaction: t });
      else await ProjectPreference.create({ roundId: round.id, userId: req.user.id, projectId: project.id, rank: mine.length + 1, proposalId: proposal.id }, { transaction: t });
    });
    res.json(await studentView(round, req.user.id));
  }),

  inviteMore: handle('inviteMore', async (req, res) => {
    const proposal = await ProjectProposal.findByPk(req.params.proposalId);
    if (!proposal || proposal.proposerId !== req.user.id || proposal.status !== 'ACTIVE') return fail(res, 404, 'Proposal not found');
    req.params.id = proposal.roundId;
    const round = await studentRound(req);
    requireOpen(round);
    const ids = [...new Set((Array.isArray(req.body?.memberIds) ? req.body.memberIds : []).map(String))].filter((id) => id !== req.user.id);
    const classmates = new Set((await cohort(round.academicSessionId)).map((s) => s.id));
    if (!ids.length || !ids.every((id) => classmates.has(id))) return fail(res, 400, 'Choose classmates in your session');
    await sequelize.transaction(async (t) => {
      const members = await proposalPeople(proposal, t);
      const live = members.filter((m) => ['INVITED', 'ACCEPTED'].includes(m.status));
      const fresh = ids.filter((id) => !live.some((m) => m.userId === id));
      if (live.length + fresh.length > round.teamSize - 1) throw httpError(400, `A team is at most ${round.teamSize} — cancel an invitation to make room`);
      for (const id of fresh) {
        const old = members.find((m) => m.userId === id);
        if (old) await old.update({ status: 'INVITED', respondedAt: null }, { transaction: t });
        else await ProjectProposalMember.create({ proposalId: proposal.id, roundId: round.id, userId: id }, { transaction: t });
      }
    });
    res.json(await studentView(round, req.user.id));
  }),

  cancelInvite: handle('cancelInvite', async (req, res) => {
    const proposal = await ProjectProposal.findByPk(req.params.proposalId);
    if (!proposal || proposal.proposerId !== req.user.id || proposal.status !== 'ACTIVE') return fail(res, 404, 'Proposal not found');
    req.params.id = proposal.roundId;
    const round = await studentRound(req);
    requireOpen(round);
    const member = await ProjectProposalMember.findOne({ where: { proposalId: proposal.id, userId: req.body?.userId } });
    if (!member || member.status !== 'INVITED') return fail(res, 400, 'Only a pending invitation can be cancelled');
    await member.update({ status: 'CANCELLED', respondedAt: new Date() });
    res.json(await studentView(round, req.user.id));
  }),

  withdraw: handle('withdraw', async (req, res) => {
    const proposal = await ProjectProposal.findByPk(req.params.proposalId);
    if (!proposal || proposal.proposerId !== req.user.id || proposal.status !== 'ACTIVE') return fail(res, 404, 'Proposal not found');
    req.params.id = proposal.roundId;
    const round = await studentRound(req);
    requireOpen(round);
    await sequelize.transaction(async (t) => withdrawProposal(proposal, t));
    res.json(await studentView(round, req.user.id));
  }),

  // Accepting uses one of the student's choices — or turns their own pick of
  // the same project into this team.
  respond: handle('respond', async (req, res) => {
    const proposal = await ProjectProposal.findByPk(req.params.proposalId);
    if (!proposal || proposal.status !== 'ACTIVE') return fail(res, 404, 'This proposal has been withdrawn');
    req.params.id = proposal.roundId;
    const round = await studentRound(req);
    requireOpen(round);
    const accept = !!req.body?.accept;
    if (accept && isSelection(await ProjectItem.findByPk(proposal.projectId))) return fail(res, 400, 'This project is now filled by selection — teams cannot be proposed for it');
    await sequelize.transaction(async (t) => {
      const member = await ProjectProposalMember.findOne({ where: { proposalId: proposal.id, userId: req.user.id }, transaction: t, lock: t.LOCK.UPDATE });
      if (!member || member.status !== 'INVITED') throw httpError(400, 'This invitation is no longer open');
      if (!accept) {
        await member.update({ status: 'DECLINED', respondedAt: new Date() }, { transaction: t });
        return;
      }
      const mine = await ProjectPreference.findAll({ where: { roundId: round.id, userId: req.user.id }, transaction: t, lock: t.LOCK.UPDATE });
      const same = mine.find((p) => p.projectId === proposal.projectId);
      if (same && same.proposalId) {
        const other = await ProjectProposal.findByPk(same.proposalId, { transaction: t });
        if (other && other.status === 'ACTIVE') throw httpError(400, 'You are already in another team for this project — leave it first');
      }
      if (!same && mine.length >= round.preferenceCount) throw httpError(400, `You already have ${round.preferenceCount} choices — remove one to accept`);
      if (same) await same.update({ proposalId: proposal.id }, { transaction: t });
      else await ProjectPreference.create({ roundId: round.id, userId: req.user.id, projectId: proposal.projectId, rank: mine.length + 1, proposalId: proposal.id }, { transaction: t });
      await member.update({ status: 'ACCEPTED', respondedAt: new Date() }, { transaction: t });
    });
    res.json(await studentView(round, req.user.id));
  }),
};

// One round as a student sees it.
async function studentView(round, userId) {
  const session = await AcademicSession.findByPk(round.academicSessionId, { attributes: ['name'] });
  const projects = await ProjectItem.findAll({ where: { roundId: round.id }, order: [['sortOrder', 'ASC'], ['createdAt', 'ASC']] });
  const mine = await ProjectPreference.findAll({ where: { roundId: round.id, userId }, order: [['rank', 'ASC']] });

  // Proposals I made or was invited to.
  const asMember = await ProjectProposalMember.findAll({ where: { roundId: round.id, userId } });
  const proposalIds = new Set(asMember.map((m) => m.proposalId));
  const own = await ProjectProposal.findAll({ where: { roundId: round.id, proposerId: userId, status: 'ACTIVE' } });
  own.forEach((p) => proposalIds.add(p.id));
  const proposals = await ProjectProposal.findAll({ where: { id: { [Op.in]: [...proposalIds] }, status: 'ACTIVE' } });
  const members = await ProjectProposalMember.findAll({ where: { proposalId: { [Op.in]: proposals.map((p) => p.id) } } });
  const peopleIds = new Set([...proposals.map((p) => p.proposerId), ...members.map((m) => m.userId)]);

  let team = null;
  let selection = null;
  if (round.status === 'PUBLISHED') {
    const mineSel = await ProjectSelection.findOne({ where: { roundId: round.id, userId } });
    if (mineSel) {
      const list = await ProjectSelection.findAll({ where: { projectId: mineSel.projectId } });
      list.forEach((x) => peopleIds.add(x.userId));
      selection = { projectId: mineSel.projectId, members: list.map((x) => x.userId) };
    }
    const membership = await ProjectTeamMember.findOne({ where: { roundId: round.id, userId } });
    if (membership) {
      const t = await ProjectTeam.findByPk(membership.teamId);
      const mates = await ProjectTeamMember.findAll({ where: { teamId: membership.teamId } });
      mates.forEach((m) => peopleIds.add(m.userId));
      const tp = projects.find((p) => p.id === t.projectId);
      const board = (t.board || tp?.mentorBoard || '').trim() || null;
      // The faculty on the team's mentor board, so students can meet them.
      let boardFaculty = [];
      if (board) {
        const rows = await ProjectBoardMember.findAll({ where: { roundId: round.id } });
        const ids = rows.filter((r) => r.board.trim().toLowerCase() === board.toLowerCase()).map((r) => r.userId);
        const fac = await User.findAll({ where: { id: { [Op.in]: ids }, status: 'ACTIVE' }, attributes: ['id', 'firstName', 'lastName'] });
        boardFaculty = fac.map((u) => fullName(u)).sort((a, b) => a.localeCompare(b));
      }
      team = { id: t.id, number: t.number, projectId: t.projectId, board, boardFaculty, members: mates.map((m) => m.userId) };
    }
  }
  const users = await User.findAll({ where: { id: { [Op.in]: [...peopleIds] } }, attributes: ['id', 'firstName', 'lastName', 'email', 'registrationNumber'] });
  const person = (id, withEmail) => {
    const u = users.find((x) => x.id === id);
    return { id, name: u ? fullName(u) : 'Student', registrationNumber: u?.registrationNumber || '', ...(withEmail && u ? { email: u.email } : {}) };
  };

  return {
    round: {
      id: round.id,
      title: round.title,
      instructions: round.instructions,
      sessionName: session?.name || '',
      status: round.status,
      isOpen: isOpen(round),
      closesAt: round.closesAt,
      teamSize: round.teamSize,
      preferenceCount: round.preferenceCount,
      swapsOpen: round.status === 'PUBLISHED' && !!round.swapsOpen,
      chatOpen: round.status === 'PUBLISHED' && round.chatOpen !== false,
    },
    // Highlighted projects first, otherwise in the staff order.
    projects: [...projects.filter((p) => p.highlighted), ...projects.filter((p) => !p.highlighted)].map(publicProject),
    preferences: mine.map((p) => ({ projectId: p.projectId, rank: p.rank, proposalId: p.proposalId })),
    proposals: proposals.map((p) => {
      const mineAsMember = asMember.find((m) => m.proposalId === p.id);
      return {
        id: p.id,
        projectId: p.projectId,
        isProposer: p.proposerId === userId,
        myStatus: p.proposerId === userId ? 'PROPOSER' : mineAsMember?.status,
        proposer: person(p.proposerId),
        members: members.filter((m) => m.proposalId === p.id && !['CANCELLED'].includes(m.status))
          .map((m) => ({ ...person(m.userId), status: m.status })),
      };
    }).filter((p) => p.isProposer || ['INVITED', 'ACCEPTED'].includes(p.myStatus)),
    team: team ? { ...team, members: team.members.map((id) => person(id, true)) } : null,
    selection: selection ? { ...selection, members: selection.members.map((id) => person(id, true)) } : null,
    // Required here rather than at the top: the swap controller requires this file.
    swaps: await require('./projectSwapController').studentSwaps(round, userId),
  };
}

module.exports = projectController;
module.exports._scrub = { scrubNotes, scrubName };
// Shared with the swap and board controller.
module.exports._h = { json, canManage, fullName, text, fail, handle, httpError, cohort, loadRound, studentRound, staffProject, isSelection };
