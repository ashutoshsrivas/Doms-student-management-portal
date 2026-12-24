// Published teams: the mentor board each team belongs to, the faculty on
// each board, and students swapping places.
//
// A swap: student A asks student B (in another team). B accepts. Then one
// faculty member from each of the two teams' boards approves (one approval
// when both teams are on the same board). Admin/HOD may approve for any
// board. On the last approval the two students trade teams.
const { Op } = require('sequelize');
const {
  sequelize, ProjectRound, ProjectItem, ProjectPreference, ProjectTeam, ProjectTeamMember,
  ProjectSelection, ProjectBoardMember, ProjectSwap, ProjectBoardPost, ProjectMark, ProjectTeamMessage, ProjectFile, AcademicSession, User,
} = require('../models');
const { _h } = require('./projectController');

const { json, canManage, fullName, text, fail, handle, httpError, cohort, loadRound, studentRound, staffProject, isSelection } = _h;

// Every staff account can see the published teams; students cannot.
const canView = (user) => !!user && user.role !== 'STUDENT';
const OPEN = ['REQUESTED', 'ACCEPTED'];
const sameBoard = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const boardOf = (team, project) => (team?.board || project?.mentorBoard || '').trim() || null;

async function teamOf(roundId, userId, t) {
  const m = await ProjectTeamMember.findOne({ where: { roundId, userId }, transaction: t });
  return m ? ProjectTeam.findByPk(m.teamId, { transaction: t }) : null;
}

async function boardsOfUser(roundId, userId) {
  const rows = await ProjectBoardMember.findAll({ where: { roundId, userId } });
  return rows.map((r) => r.board);
}

// Which of a swap's approvals this person may give.
function approvalsFor(swap, user, myBoards) {
  const admin = canManage(user);
  const mine = (b) => admin || myBoards.some((x) => sameBoard(x, b));
  const out = [];
  if (!swap.requesterBoardBy && mine(swap.requesterBoard)) out.push('requester');
  if (!swap.targetBoardBy && mine(swap.targetBoard)) out.push('target');
  return out;
}

async function people(ids) {
  const users = await User.findAll({ where: { id: { [Op.in]: [...new Set(ids.filter(Boolean))] } }, attributes: ['id', 'firstName', 'lastName', 'email', 'registrationNumber'] });
  return new Map(users.map((u) => [u.id, { id: u.id, name: fullName(u), registrationNumber: u.registrationNumber || '', email: u.email }]));
}

async function shapeSwaps(swaps) {
  const teams = await ProjectTeam.findAll({ where: { id: { [Op.in]: [...new Set(swaps.flatMap((s) => [s.requesterTeamId, s.targetTeamId]))] } } });
  const projects = await ProjectItem.findAll({ where: { id: { [Op.in]: [...new Set(teams.map((t) => t.projectId))] } }, attributes: ['id', 'code', 'title'] });
  const who = await people(swaps.flatMap((s) => [s.requesterId, s.targetId, s.requesterBoardBy, s.targetBoardBy, s.decidedBy]));
  const team = (id) => {
    const t = teams.find((x) => x.id === id);
    const p = t && projects.find((x) => x.id === t.projectId);
    return t ? { id: t.id, number: t.number, projectId: t.projectId, projectCode: p?.code || '', projectTitle: p?.title || '' } : null;
  };
  return swaps.map((s) => ({
    id: s.id,
    status: s.status,
    message: s.message,
    note: s.note,
    createdAt: s.createdAt,
    respondedAt: s.respondedAt,
    decidedAt: s.decidedAt,
    requester: who.get(s.requesterId) || null,
    target: who.get(s.targetId) || null,
    requesterTeam: team(s.requesterTeamId),
    targetTeam: team(s.targetTeamId),
    requesterBoard: s.requesterBoard,
    targetBoard: s.targetBoard,
    requesterBoardBy: s.requesterBoardBy ? (who.get(s.requesterBoardBy)?.name || 'Staff') : null,
    targetBoardBy: s.targetBoardBy ? (who.get(s.targetBoardBy)?.name || 'Staff') : null,
    requesterBoardAt: s.requesterBoardAt,
    targetBoardAt: s.targetBoardAt,
    decidedBy: s.decidedBy ? (who.get(s.decidedBy)?.name || 'Staff') : null,
  }));
}

// Both students still where the swap found them? If not, it can no longer
// go through as asked.
async function stillValid(swap, t) {
  const a = await ProjectTeamMember.findOne({ where: { roundId: swap.roundId, userId: swap.requesterId }, transaction: t });
  const b = await ProjectTeamMember.findOne({ where: { roundId: swap.roundId, userId: swap.targetId }, transaction: t });
  return !!a && !!b && a.teamId === swap.requesterTeamId && b.teamId === swap.targetTeamId;
}

// Trade the two students' places, then void any other open request that
// involves either of them — their teams have changed under it.
async function carryOut(swap, t) {
  const rows = await ProjectTeamMember.findAll({ where: { roundId: swap.roundId, userId: { [Op.in]: [swap.requesterId, swap.targetId] } }, transaction: t, lock: t.LOCK.UPDATE });
  const a = rows.find((r) => r.userId === swap.requesterId);
  const b = rows.find((r) => r.userId === swap.targetId);
  if (!a || !b || a.teamId !== swap.requesterTeamId || b.teamId !== swap.targetTeamId) throw httpError(409, 'One of the students has changed team since this was asked — it can no longer go through');
  const teams = await ProjectTeam.findAll({ where: { id: { [Op.in]: [a.teamId, b.teamId] } }, transaction: t });
  const projectOf = (teamId) => teams.find((x) => x.id === teamId)?.projectId;
  const rankFor = async (userId, projectId) => {
    const p = await ProjectPreference.findOne({ where: { roundId: swap.roundId, userId, projectId }, transaction: t });
    return p ? p.rank : 0;
  };
  const aTo = b.teamId;
  const bTo = a.teamId;
  await a.update({ teamId: aTo, matchedRank: await rankFor(a.userId, projectOf(aTo)), proposalId: null }, { transaction: t });
  await b.update({ teamId: bTo, matchedRank: await rankFor(b.userId, projectOf(bTo)), proposalId: null }, { transaction: t });
  await ProjectSwap.update(
    { status: 'VOID', note: 'One of the students changed team through another swap', decidedAt: new Date() },
    { where: { roundId: swap.roundId, id: { [Op.ne]: swap.id }, status: { [Op.in]: OPEN }, [Op.or]: [
      { requesterId: { [Op.in]: [swap.requesterId, swap.targetId] } },
      { targetId: { [Op.in]: [swap.requesterId, swap.targetId] } },
    ] }, transaction: t },
  );
}

const projectSwapController = {
  // ───────────────────────── Students ─────────────────────────

  // Every team in the round with its members — shown only inside the swap
  // panel, once teams are published and swaps are open.
  swapOptions: handle('swapOptions', async (req, res) => {
    const round = await studentRound(req);
    if (round.status !== 'PUBLISHED' || !round.swapsOpen) return fail(res, 400, 'Swaps are not open');
    const mine = await teamOf(round.id, req.user.id);
    const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, order: [['number', 'ASC']] });
    const members = await ProjectTeamMember.findAll({ where: { roundId: round.id } });
    const projects = await ProjectItem.findAll({ where: { roundId: round.id }, attributes: ['id', 'code', 'title'] });
    const students = new Map((await cohort(round.academicSessionId)).map((s) => [s.id, s]));
    res.json({
      myTeamId: mine?.id || null,
      teams: teams.map((t) => {
        const p = projects.find((x) => x.id === t.projectId);
        return {
          id: t.id,
          number: t.number,
          projectId: t.projectId,
          projectCode: p?.code || '',
          projectTitle: p?.title || '',
          members: members.filter((m) => m.teamId === t.id).map((m) => {
            const s = students.get(m.userId);
            return { id: m.userId, name: s?.name || 'Student', registrationNumber: s?.registrationNumber || '', section: s?.section || '' };
          }),
        };
      }),
    });
  }),

  requestSwap: handle('requestSwap', async (req, res) => {
    const round = await studentRound(req);
    if (round.status !== 'PUBLISHED' || !round.swapsOpen) return fail(res, 400, 'Swaps are not open');
    const targetId = String(req.body?.targetId || '');
    if (targetId === req.user.id) return fail(res, 400, 'Choose another student');
    const swap = await sequelize.transaction(async (t) => {
      const mine = await teamOf(round.id, req.user.id, t);
      if (!mine) throw httpError(400, 'You are not in a team, so there is nothing to swap');
      const theirs = await teamOf(round.id, targetId, t);
      if (!theirs) throw httpError(400, 'That student is not in a team');
      if (theirs.id === mine.id) throw httpError(400, 'You are already in the same team');
      const open = await ProjectSwap.findOne({ where: { roundId: round.id, requesterId: req.user.id, status: { [Op.in]: OPEN } }, transaction: t });
      if (open) throw httpError(400, 'You already have a swap request in progress — cancel it first');
      const pair = await ProjectSwap.findOne({ where: { roundId: round.id, status: { [Op.in]: OPEN }, [Op.or]: [
        { requesterId: targetId, targetId: req.user.id },
      ] }, transaction: t });
      if (pair) throw httpError(400, 'This student has already asked to swap with you — answer their request instead');
      return ProjectSwap.create({
        roundId: round.id,
        requesterId: req.user.id,
        targetId,
        requesterTeamId: mine.id,
        targetTeamId: theirs.id,
        message: text(req.body?.message, 500),
      }, { transaction: t });
    });
    res.status(201).json({ message: 'Request sent', id: swap.id });
  }),

  // The other student says yes or no. Yes passes it to the boards.
  respondSwap: handle('respondSwap', async (req, res) => {
    const swap = await ProjectSwap.findByPk(req.params.swapId);
    if (!swap || swap.targetId !== req.user.id) return fail(res, 404, 'Request not found');
    if (swap.status !== 'REQUESTED') return fail(res, 400, 'This request has already been answered');
    const round = await loadRound(swap.roundId);
    if (round.status !== 'PUBLISHED' || !round.swapsOpen) return fail(res, 400, 'Swaps are not open');
    if (!req.body?.accept) {
      await swap.update({ status: 'DECLINED', respondedAt: new Date() });
      return res.json({ message: 'Declined' });
    }
    if (!(await stillValid(swap))) {
      await swap.update({ status: 'VOID', note: 'One of the students changed team before it was accepted', decidedAt: new Date() });
      return fail(res, 409, 'One of you has changed team since this was asked, so it was cancelled');
    }
    const teams = await ProjectTeam.findAll({ where: { id: { [Op.in]: [swap.requesterTeamId, swap.targetTeamId] } } });
    const projects = await ProjectItem.findAll({ where: { id: { [Op.in]: teams.map((x) => x.projectId) } } });
    const boardFor = (teamId) => {
      const tm = teams.find((x) => x.id === teamId);
      return boardOf(tm, projects.find((p) => p.id === tm?.projectId));
    };
    const requesterBoard = boardFor(swap.requesterTeamId);
    const targetBoard = boardFor(swap.targetTeamId);
    // One board looks after both teams: one approval does for both.
    const single = sameBoard(requesterBoard, targetBoard);
    await swap.update({
      status: 'ACCEPTED',
      respondedAt: new Date(),
      requesterBoard,
      targetBoard,
      ...(single ? { targetBoardBy: null } : {}),
    });
    res.json({ message: single ? `Accepted — waiting for Board ${requesterBoard || '(none)'} to approve` : `Accepted — waiting for Boards ${requesterBoard || '(none)'} and ${targetBoard || '(none)'} to approve` });
  }),

  cancelSwap: handle('cancelSwap', async (req, res) => {
    const swap = await ProjectSwap.findByPk(req.params.swapId);
    if (!swap || swap.requesterId !== req.user.id) return fail(res, 404, 'Request not found');
    if (!OPEN.includes(swap.status)) return fail(res, 400, 'This request is already closed');
    await swap.update({ status: 'CANCELLED', decidedAt: new Date() });
    res.json({ message: 'Request cancelled' });
  }),

  // ───────────────────── Faculty and staff ─────────────────────

  // Published rounds: every team, the swaps waiting on this person's boards,
  // and which boards they sit on.
  boardView: handle('boardView', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    const admin = canManage(req.user);
    const rounds = await ProjectRound.findAll({ where: { status: 'PUBLISHED' }, order: [['publishedAt', 'DESC']] });
    const out = [];
    for (const round of rounds) {
      const myBoards = await boardsOfUser(round.id, req.user.id);
      const session = await AcademicSession.findByPk(round.academicSessionId, { attributes: ['name'] });
      const projects = await ProjectItem.findAll({ where: { roundId: round.id }, order: [['sortOrder', 'ASC']] });
      const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, order: [['number', 'ASC']] });
      const members = await ProjectTeamMember.findAll({ where: { roundId: round.id } });
      const selections = await ProjectSelection.findAll({ where: { roundId: round.id } });
      const students = new Map((await cohort(round.academicSessionId)).map((s) => [s.id, s]));
      const extra = await people([...members.map((m) => m.userId), ...selections.map((x) => x.userId)].filter((id) => !students.has(id)));
      const person = (id) => students.get(id) || { ...(extra.get(id) || { id, name: 'Student', registrationNumber: '' }), section: '' };
      const swaps = await ProjectSwap.findAll({ where: { roundId: round.id }, order: [['updatedAt', 'DESC']] });
      const shaped = await shapeSwaps(swaps);
      const posts = await ProjectBoardPost.findAll({ where: { roundId: round.id }, order: [['createdAt', 'DESC']] });
      const authors = await people(posts.map((p) => p.authorId));
      const postFiles = await require('./projectFileController').filesForPosts(posts.map((p) => p.id), req.user.id, admin, true);
      const meEmail = ((await User.findByPk(req.user.id, { attributes: ['email'] }))?.email || '').trim().toLowerCase();
      const fileCounts = await ProjectFile.findAll({ where: { roundId: round.id, projectId: { [Op.ne]: null } }, attributes: ['projectId', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['projectId'], raw: true });
      const marks = await ProjectMark.findAll({ where: { roundId: round.id }, attributes: ['teamId', 'facultyId', 'studentId'] });
      const msgCounts = await ProjectTeamMessage.findAll({
        where: { roundId: round.id }, attributes: ['teamId', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['teamId'], raw: true,
      });
      out.push({
        round: { id: round.id, title: round.title, sessionName: session?.name || '', swapsOpen: !!round.swapsOpen, teamSize: round.teamSize },
        myBoards,
        isAdmin: admin,
        // Faculty work as a board: projects are shown without the name of
        // the faculty who proposed them (staff keep it on the manage screen).
        projects: projects.map((p) => {
          const { facultyName, facultyEmail, ...rest } = staffProject(p);
          return {
            ...rest,
            ...(admin ? { facultyName, facultyEmail } : {}),
            proposedByMe: !!meEmail && (facultyEmail || '').trim().toLowerCase() === meEmail,
            files: Number(fileCounts.find((c) => c.projectId === p.id)?.n || 0),
          };
        }),
        teams: teams.map((t) => {
          const p = projects.find((x) => x.id === t.projectId);
          return { id: t.id, number: t.number, projectId: t.projectId, board: boardOf(t, p), members: members.filter((m) => m.teamId === t.id).map((m) => person(m.userId)) };
        }),
        lists: projects.filter(isSelection).map((p) => ({ projectId: p.id, members: selections.filter((x) => x.projectId === p.id).map((x) => person(x.userId)) })),
        swaps: shaped.map((s, i) => ({ ...s, canApprove: swaps[i].status === 'ACCEPTED' ? approvalsFor(swaps[i], req.user, myBoards) : [] })),
        posts: posts.map((p) => ({
          files: postFiles.get(p.id) || [],
          id: p.id, board: p.board, teamId: p.teamId, kind: p.kind, title: p.title, body: p.body, link: p.link,
          meetingAt: p.meetingAt, createdAt: p.createdAt, author: authors.get(p.authorId)?.name || 'Staff',
          canDelete: admin || p.authorId === req.user.id,
        })),
        rubric: json(round.rubric, []),
        // Per team: how many faculty have marked it, and whether I have.
        assessed: Object.fromEntries(teams.map((t) => {
          const mine = marks.filter((x) => x.teamId === t.id);
          return [t.id, { faculty: new Set(mine.map((x) => x.facultyId)).size, byMe: mine.some((x) => x.facultyId === req.user.id) }];
        })),
        messages: Object.fromEntries(msgCounts.map((c) => [c.teamId, Number(c.n)])),
        chatOpen: round.chatOpen !== false,
      });
    }
    res.json({ rounds: out });
  }),

  approveSwap: handle('approveSwap', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    let done = false;
    await sequelize.transaction(async (t) => {
      const swap = await ProjectSwap.findByPk(req.params.swapId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!swap) throw httpError(404, 'Request not found');
      if (swap.status !== 'ACCEPTED') throw httpError(400, 'This request is not waiting for approval');
      const round = await ProjectRound.findByPk(swap.roundId, { transaction: t });
      if (round.status !== 'PUBLISHED') throw httpError(400, 'Teams are not published');
      const can = approvalsFor(swap, req.user, await boardsOfUser(swap.roundId, req.user.id));
      if (!can.length) throw httpError(403, 'You are not on either board for this swap');
      const now = new Date();
      const patch = {};
      const single = sameBoard(swap.requesterBoard, swap.targetBoard);
      if (can.includes('requester') || (single && can.includes('target'))) Object.assign(patch, { requesterBoardBy: req.user.id, requesterBoardAt: now });
      if (can.includes('target') || (single && can.includes('requester'))) Object.assign(patch, { targetBoardBy: req.user.id, targetBoardAt: now });
      await swap.update(patch, { transaction: t });
      if (swap.requesterBoardBy && swap.targetBoardBy) {
        if (!(await stillValid(swap, t))) {
          await swap.update({ status: 'VOID', note: 'One of the students changed team before it was approved', decidedAt: now }, { transaction: t });
          return;
        }
        await carryOut(swap, t);
        await swap.update({ status: 'DONE', decidedBy: req.user.id, decidedAt: now }, { transaction: t });
        done = true;
      }
    });
    const swap = await ProjectSwap.findByPk(req.params.swapId);
    if (swap.status === 'VOID') return fail(res, 409, 'One of the students has changed team since — the swap was cancelled');
    res.json({ message: done ? 'Approved — the students have swapped teams' : 'Approved — waiting for the other board' });
  }),

  rejectSwap: handle('rejectSwap', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    const swap = await ProjectSwap.findByPk(req.params.swapId);
    if (!swap) return fail(res, 404, 'Request not found');
    if (swap.status !== 'ACCEPTED') return fail(res, 400, 'This request is not waiting for approval');
    const can = canManage(req.user) || (await boardsOfUser(swap.roundId, req.user.id)).some((b) => sameBoard(b, swap.requesterBoard) || sameBoard(b, swap.targetBoard));
    if (!can) return fail(res, 403, 'You are not on either board for this swap');
    await swap.update({ status: 'REJECTED', decidedBy: req.user.id, decidedAt: new Date(), note: text(req.body?.note, 500) });
    res.json({ message: 'Swap turned down' });
  }),

  // ─────────────────────────── Staff ───────────────────────────

  boards: handle('boards', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const rows = await ProjectBoardMember.findAll({ where: { roundId: round.id }, order: [['board', 'ASC'], ['createdAt', 'ASC']] });
    const users = await User.findAll({ where: { id: { [Op.in]: rows.map((r) => r.userId) } }, attributes: ['id', 'firstName', 'lastName', 'email', 'approvedRole'] });
    const projects = await ProjectItem.findAll({ where: { roundId: round.id }, attributes: ['mentorBoard'] });
    const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, attributes: ['board'] });
    const names = [...new Set([...projects.map((p) => p.mentorBoard), ...teams.map((t) => t.board), ...rows.map((r) => r.board)].map((b) => (b || '').trim()).filter(Boolean))].sort();
    res.json({
      boards: names.map((b) => ({
        board: b,
        members: rows.filter((r) => sameBoard(r.board, b)).map((r) => {
          const u = users.find((x) => x.id === r.userId);
          return { userId: r.userId, name: u ? fullName(u) : 'Unknown', email: u?.email || '', role: u?.approvedRole || '' };
        }),
      })),
    });
  }),

  // Faculty accounts to put on a board.
  facultySearch: handle('facultySearch', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ people: [] });
    const like = { [Op.like]: `%${q}%` };
    const users = await User.findAll({
      where: {
        status: 'ACTIVE',
        approvedRole: { [Op.in]: ['FACULTY', 'CHAIR_HEAD', 'MENTOR', 'HOD', 'ADMIN', 'COORDINATOR'] },
        [Op.or]: [{ firstName: like }, { lastName: like }, { email: like }],
      },
      attributes: ['id', 'firstName', 'lastName', 'email', 'approvedRole'],
      limit: 15,
    });
    res.json({ people: users.map((u) => ({ userId: u.id, name: fullName(u), email: u.email, role: u.approvedRole })) });
  }),

  addBoardMember: handle('addBoardMember', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const board = text(req.body?.board, 60);
    if (!board) return fail(res, 400, 'Choose a board');
    const user = await User.findByPk(String(req.body?.userId || ''));
    if (!user || user.approvedRole === 'STUDENT') return fail(res, 400, 'Choose a faculty account');
    await ProjectBoardMember.findOrCreate({ where: { roundId: round.id, board, userId: user.id }, defaults: { addedBy: req.user.id } });
    res.json({ message: `${fullName(user)} added to Board ${board}` });
  }),

  removeBoardMember: handle('removeBoardMember', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    await ProjectBoardMember.destroy({ where: { roundId: round.id, board: String(req.body?.board || ''), userId: String(req.body?.userId || '') } });
    res.json({ message: 'Removed from the board' });
  }),

  // Put the project faculty who have portal accounts on their project's board.
  fillBoards: handle('fillBoards', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const projects = await ProjectItem.findAll({ where: { roundId: round.id } });
    let added = 0;
    for (const p of projects) {
      const board = (p.mentorBoard || '').trim();
      const email = (p.facultyEmail || '').trim().toLowerCase();
      if (!board || !email) continue;
      const user = await User.findOne({ where: { email, status: 'ACTIVE' } });
      if (!user || user.approvedRole === 'STUDENT') continue;
      const [, created] = await ProjectBoardMember.findOrCreate({ where: { roundId: round.id, board, userId: user.id }, defaults: { addedBy: req.user.id } });
      if (created) added += 1;
    }
    res.json({ message: added ? `Added ${added} faculty from the project list` : 'Nobody new to add — every project faculty with a portal account is already on their board' });
  }),

  // Every swap in the round, for the staff screen.
  roundSwaps: handle('roundSwaps', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const swaps = await ProjectSwap.findAll({ where: { roundId: round.id }, order: [['updatedAt', 'DESC']] });
    const shaped = await shapeSwaps(swaps);
    res.json({ swaps: shaped.map((s, i) => ({ ...s, canApprove: swaps[i].status === 'ACCEPTED' ? approvalsFor(swaps[i], req.user, []) : [] })) });
  }),

  setTeamBoard: handle('setTeamBoard', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const team = await ProjectTeam.findByPk(req.params.teamId);
    if (!team) return fail(res, 404, 'Team not found');
    const project = await ProjectItem.findByPk(team.projectId);
    const board = text(req.body?.board, 60);
    // Back to the project's own board is stored as "no override".
    await team.update({ board: board && !sameBoard(board, project?.mentorBoard) ? board : null });
    res.json({ message: `Team ${team.number} is now with Board ${board || project?.mentorBoard || '—'}` });
  }),
};

// The swaps a student is part of, for their own screen.
async function studentSwaps(round, userId) {
  if (round.status !== 'PUBLISHED') return [];
  const swaps = await ProjectSwap.findAll({
    where: { roundId: round.id, [Op.or]: [{ requesterId: userId }, { targetId: userId }] },
    order: [['createdAt', 'DESC']],
    limit: 20,
  });
  return (await shapeSwaps(swaps)).map((s, i) => ({
    ...s,
    mine: swaps[i].requesterId === userId,
    // Students never see board names or which faculty approved.
    requesterBoard: undefined,
    targetBoard: undefined,
    requesterBoardBy: undefined,
    targetBoardBy: undefined,
    decidedBy: undefined,
    requesterBoardAt: undefined,
    targetBoardAt: undefined,
    approvals: { requester: !!swaps[i].requesterBoardBy, target: !!swaps[i].targetBoardBy },
  }));
}

module.exports = projectSwapController;
module.exports.studentSwaps = studentSwaps;
module.exports.boardOf = boardOf;
module.exports.canView = canView;
module.exports.boardsOfUser = boardsOfUser;
module.exports.sameBoard = sameBoard;
