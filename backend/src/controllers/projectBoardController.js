// Published teams, continued: board notices and meeting links, team chat,
// and faculty marking students against the round's rubric.
const { Op } = require('sequelize');
const {
  sequelize, ProjectRound, ProjectItem, ProjectTeam, ProjectTeamMember,
  ProjectBoardPost, ProjectTeamMessage, ProjectMark, ProjectFile, User,
} = require('../models');
const { _h } = require('./projectController');
const { canView, boardsOfUser, sameBoard, boardOf } = require('./projectSwapController');

const { json, canManage, fullName, text, fail, handle, httpError, loadRound, studentRound, cohort } = _h;

async function myTeam(roundId, userId) {
  const m = await ProjectTeamMember.findOne({ where: { roundId, userId } });
  if (!m) return null;
  const team = await ProjectTeam.findByPk(m.teamId);
  const project = team && await ProjectItem.findByPk(team.projectId);
  return team ? { team, board: boardOf(team, project) } : null;
}

const shapePost = (p, forStudent) => ({
  id: p.id, board: p.board, teamId: p.teamId, kind: p.kind, title: p.title, body: p.body, link: p.link,
  meetingAt: p.meetingAt, createdAt: p.createdAt,
  // Students see the board, not the faculty member who posted.
  ...(forStudent ? {} : { authorId: p.authorId }),
});

async function shapeMessages(rows, viewerId) {
  const users = await User.findAll({ where: { id: { [Op.in]: [...new Set(rows.map((r) => r.userId))] } }, attributes: ['id', 'firstName', 'lastName'] });
  const name = new Map(users.map((u) => [u.id, fullName(u)]));
  return rows.map((r) => ({
    id: r.id, userId: r.userId, name: name.get(r.userId) || 'Student', mine: r.userId === viewerId,
    body: r.hiddenBy ? null : r.body, hidden: !!r.hiddenBy, createdAt: r.createdAt,
  }));
}

// Marks with a total, checked against the rubric.
function cleanScores(rubric, raw) {
  const out = {};
  for (const c of rubric) {
    const v = raw ? raw[c.id] : undefined;
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > Number(c.max)) throw httpError(400, `${c.name}: give a mark from 0 to ${c.max}`);
    out[c.id] = Math.round(n * 100) / 100;
  }
  return out;
}
const totalOf = (rubric, scores) => rubric.reduce((n, c) => n + (Number(scores[c.id]) || 0), 0);
const complete = (rubric, scores) => rubric.every((c) => scores[c.id] !== undefined);
const round2 = (n) => Math.round(n * 100) / 100;

const projectBoardController = {
  // ───────────────────────── Students ─────────────────────────

  // My team's board notices and chat.
  teamFeed: handle('teamFeed', async (req, res) => {
    const round = await studentRound(req);
    if (round.status !== 'PUBLISHED') return res.json({ posts: [], messages: [], chatOpen: false });
    const mine = await myTeam(round.id, req.user.id);
    if (!mine) return res.json({ posts: [], messages: [], chatOpen: false });
    const posts = mine.board ? await ProjectBoardPost.findAll({
      where: { roundId: round.id, board: mine.board, [Op.or]: [{ teamId: null }, { teamId: mine.team.id }] },
      order: [['createdAt', 'DESC']],
      limit: 50,
    }) : [];
    const msgs = await ProjectTeamMessage.findAll({ where: { teamId: mine.team.id }, order: [['createdAt', 'DESC']], limit: 200 });
    const postFiles = await require('./projectFileController').filesForPosts(posts.map((p) => p.id), null, false, false);
    res.json({
      board: mine.board,
      chatOpen: round.chatOpen !== false,
      posts: posts.map((p) => ({ ...shapePost(p, true), files: postFiles.get(p.id) || [] })),
      messages: await shapeMessages(msgs.reverse(), req.user.id),
    });
  }),

  sendMessage: handle('sendMessage', async (req, res) => {
    const round = await studentRound(req);
    if (round.status !== 'PUBLISHED' || round.chatOpen === false) return fail(res, 400, 'Team chat is closed');
    const mine = await myTeam(round.id, req.user.id);
    if (!mine) return fail(res, 400, 'You are not in a team');
    const body = text(req.body?.body, 2000);
    if (!body) return fail(res, 400, 'Write a message');
    const recent = await ProjectTeamMessage.count({ where: { teamId: mine.team.id, userId: req.user.id, createdAt: { [Op.gt]: new Date(Date.now() - 60 * 1000) } } });
    if (recent >= 10) return fail(res, 429, 'Too many messages — wait a minute');
    await ProjectTeamMessage.create({ roundId: round.id, teamId: mine.team.id, userId: req.user.id, body });
    res.status(201).json({ message: 'Sent' });
  }),

  // ───────────────────── Faculty and staff ─────────────────────

  // A board notice or meeting, for the whole board or one of its teams.
  createPost: handle('createPost', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const b = req.body || {};
    let board = text(b.board, 60);
    let teamId = b.teamId || null;
    if (teamId) {
      const team = await ProjectTeam.findOne({ where: { id: teamId, roundId: round.id } });
      if (!team) return fail(res, 404, 'Team not found');
      board = boardOf(team, await ProjectItem.findByPk(team.projectId));
    }
    if (!board) return fail(res, 400, 'Choose a board');
    if (!canManage(req.user) && !(await boardsOfUser(round.id, req.user.id)).some((x) => sameBoard(x, board))) {
      return fail(res, 403, `You are not on Board ${board}`);
    }
    const title = text(b.title, 200);
    if (!title) return fail(res, 400, 'Give it a title');
    const link = text(b.link, 500);
    if (link && !/^https?:\/\//i.test(link)) return fail(res, 400, 'The link must start with http:// or https://');
    const kind = b.kind === 'MEETING' ? 'MEETING' : 'NOTICE';
    const meetingAt = b.meetingAt ? new Date(b.meetingAt) : null;
    if (meetingAt && Number.isNaN(meetingAt.getTime())) return fail(res, 400, 'Check the meeting time');
    const created = await ProjectBoardPost.create({ roundId: round.id, board, teamId, kind, title, body: text(b.body, 5000), link, meetingAt, authorId: req.user.id });
    res.status(201).json({ id: created?.id, message: teamId ? 'Posted to the team' : `Posted to every team on Board ${board}` });
  }),

  deletePost: handle('deletePost', async (req, res) => {
    const post = await ProjectBoardPost.findByPk(req.params.postId);
    if (!post) return fail(res, 404, 'Not found');
    if (!canManage(req.user) && post.authorId !== req.user.id) return fail(res, 403, 'Only the person who posted it can remove it');
    await ProjectFile.destroy({ where: { postId: post.id } });
    await post.destroy();
    res.json({ message: 'Removed' });
  }),

  // Staff read any team's chat.
  teamMessages: handle('teamMessages', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    const team = await ProjectTeam.findByPk(req.params.teamId);
    if (!team) return fail(res, 404, 'Team not found');
    const msgs = await ProjectTeamMessage.findAll({ where: { teamId: team.id }, order: [['createdAt', 'ASC']], limit: 1000 });
    const out = await shapeMessages(msgs, req.user.id);
    // Staff still read hidden messages.
    msgs.forEach((m, i) => { if (m.hiddenBy) out[i].body = m.body; });
    res.json({ messages: out, canHide: canManage(req.user) });
  }),

  hideMessage: handle('hideMessage', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const msg = await ProjectTeamMessage.findByPk(req.params.messageId);
    if (!msg) return fail(res, 404, 'Not found');
    await msg.update({ hiddenBy: req.body?.hide === false ? null : req.user.id });
    res.json({ message: req.body?.hide === false ? 'Shown again' : 'Hidden from students' });
  }),

  // ───────────────────────── Assessment ─────────────────────────

  setRubric: handle('setRubric', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const list = Array.isArray(req.body?.criteria) ? req.body.criteria : [];
    const seen = new Set();
    const criteria = list.map((c, i) => {
      const name = text(c.name, 120);
      const max = Number(c.max);
      if (!name) throw httpError(400, `Criterion ${i + 1} needs a name`);
      if (!Number.isFinite(max) || max <= 0 || max > 1000) throw httpError(400, `${name}: maximum marks must be more than 0`);
      let id = String(c.id || '').slice(0, 40) || `c${Date.now().toString(36)}${i}`;
      while (seen.has(id)) id += 'x';
      seen.add(id);
      return { id, name, max, description: text(c.description, 500) };
    });
    await round.update({ rubric: JSON.stringify(criteria) });
    res.json({ message: 'Rubric saved', rubric: criteria });
  }),

  // One team for marking: its students, the rubric, and my marks.
  assessTeam: handle('assessTeam', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    const team = await ProjectTeam.findByPk(req.params.teamId);
    if (!team) return fail(res, 404, 'Team not found');
    const round = await loadRound(team.roundId);
    const rubric = json(round.rubric, []);
    const members = await ProjectTeamMember.findAll({ where: { teamId: team.id } });
    const users = await User.findAll({ where: { id: { [Op.in]: members.map((m) => m.userId) } }, attributes: ['id', 'firstName', 'lastName', 'registrationNumber'] });
    const marks = await ProjectMark.findAll({ where: { teamId: team.id, facultyId: req.user.id } });
    const project = await ProjectItem.findByPk(team.projectId);
    res.json({
      team: { id: team.id, number: team.number, projectCode: project?.code || '', projectTitle: project?.title || '', board: boardOf(team, project) },
      rubric,
      students: users.map((u) => {
        const mk = marks.find((x) => x.studentId === u.id);
        return { id: u.id, name: fullName(u), registrationNumber: u.registrationNumber || '', scores: mk ? json(mk.scores, {}) : {}, comment: mk?.comment || '' };
      }).sort((a, b) => a.name.localeCompare(b.name)),
    });
  }),

  saveMarks: handle('saveMarks', async (req, res) => {
    if (!canView(req.user)) return fail(res, 403, 'Not authorized');
    const team = await ProjectTeam.findByPk(req.params.teamId);
    if (!team) return fail(res, 404, 'Team not found');
    const round = await loadRound(team.roundId);
    if (round.status !== 'PUBLISHED') return fail(res, 400, 'Teams are not published');
    const rubric = json(round.rubric, []);
    if (!rubric.length) return fail(res, 400, 'The rubric has not been set yet');
    const memberIds = new Set((await ProjectTeamMember.findAll({ where: { teamId: team.id } })).map((m) => m.userId));
    const rows = Array.isArray(req.body?.students) ? req.body.students : [];
    let saved = 0;
    await sequelize.transaction(async (t) => {
      for (const r of rows) {
        if (!memberIds.has(r.id)) continue;
        const scores = cleanScores(rubric, r.scores);
        const existing = await ProjectMark.findOne({ where: { roundId: round.id, studentId: r.id, facultyId: req.user.id }, transaction: t });
        if (!Object.keys(scores).length) {
          if (existing) await existing.destroy({ transaction: t });
          continue;
        }
        const data = { teamId: team.id, scores: JSON.stringify(scores), comment: text(r.comment, 1000) };
        if (existing) await existing.update(data, { transaction: t });
        else await ProjectMark.create({ roundId: round.id, studentId: r.id, facultyId: req.user.id, ...data }, { transaction: t });
        saved += 1;
      }
    });
    res.json({ message: saved ? `Marks saved for ${saved} student${saved === 1 ? '' : 's'}` : 'Marks cleared' });
  }),

  // Staff: every student's marks from each faculty member and the average.
  results: handle('results', async (req, res) => {
    if (!canManage(req.user)) return fail(res, 403, 'Not authorized');
    const round = await loadRound(req.params.id);
    const rubric = json(round.rubric, []);
    const max = rubric.reduce((n, c) => n + Number(c.max), 0);
    const teams = await ProjectTeam.findAll({ where: { roundId: round.id }, order: [['number', 'ASC']] });
    const members = await ProjectTeamMember.findAll({ where: { roundId: round.id } });
    const projects = await ProjectItem.findAll({ where: { roundId: round.id }, attributes: ['id', 'code', 'title', 'mentorBoard'] });
    const marks = await ProjectMark.findAll({ where: { roundId: round.id } });
    const people = new Map((await cohort(round.academicSessionId)).map((s) => [s.id, s]));
    const faculty = await User.findAll({ where: { id: { [Op.in]: [...new Set(marks.map((m) => m.facultyId))] } }, attributes: ['id', 'firstName', 'lastName'] });
    const fname = new Map(faculty.map((u) => [u.id, fullName(u)]));
    const out = teams.map((t) => {
      const p = projects.find((x) => x.id === t.projectId);
      const students = members.filter((m) => m.teamId === t.id).map((m) => {
        const mine = marks.filter((x) => x.studentId === m.userId).map((x) => {
          const scores = json(x.scores, {});
          return { facultyId: x.facultyId, faculty: fname.get(x.facultyId) || 'Faculty', scores, total: round2(totalOf(rubric, scores)), complete: complete(rubric, scores), comment: x.comment || '' };
        });
        const avgBy = (id) => {
          const v = mine.map((x) => x.scores[id]).filter((n) => n !== undefined);
          return v.length ? round2(v.reduce((a, b) => a + Number(b), 0) / v.length) : null;
        };
        const s = people.get(m.userId);
        return {
          id: m.userId,
          name: s?.name || 'Student',
          registrationNumber: s?.registrationNumber || '',
          section: s?.section || '',
          marks: mine,
          assessors: mine.length,
          criteria: Object.fromEntries(rubric.map((c) => [c.id, avgBy(c.id)])),
          final: mine.length ? round2(mine.reduce((a, b) => a + b.total, 0) / mine.length) : null,
        };
      });
      const finals = students.map((x) => x.final).filter((n) => n !== null);
      return {
        id: t.id, number: t.number, projectCode: p?.code || '', projectTitle: p?.title || '', board: boardOf(t, p),
        students, average: finals.length ? round2(finals.reduce((a, b) => a + b, 0) / finals.length) : null,
      };
    });
    res.json({ rubric, max, teams: out });
  }),
};

module.exports = projectBoardController;
