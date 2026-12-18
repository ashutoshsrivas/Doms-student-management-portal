// Team matching for project rounds. Pure: takes the cohort and their choices,
// returns teams. Nothing here touches the database, so it can be run and
// re-run safely before anything is saved.
//
// What it tries to do, in order of importance:
//   1. Keep proposed teams together on the project they proposed.
//   2. Give each student the highest-ranked preference it can.
//   3. Make teams of `teamSize` (5); teams of minTeamSize..teamSize-1 (3–4)
//      are fine — it does not force-fill them from outside.
//   4. Never put a student who chose nothing into a team with students who
//      did: non-responders are teamed with non-responders, on whatever
//      projects still have room.
//   5. With balanceBoards, spread teams evenly over the mentor boards: no
//      board takes more than its share of new teams while others have room.
//
// Input
//   students:  [userId]                       — everyone to be placed
//   prefs:     { userId: [{ projectId, rank, proposalId }] }
//   proposals: [{ id, projectId, members: [userId] }]  — proposer + accepted
//   projects:  [{ id, domain, board, maxTeams }]   — team projects only
//   responded: [userId] — made any choice at all (also counts a student whose
//              only choices were staff-selected projects they did not get)
//   teamSize, minTeamSize, teamsPerProject (default cap when maxTeams empty),
//   balanceBoards
// Output
//   { teams: [{ projectId, kind, members: [{ userId, matchedRank, proposalId }] }], summary }

const crypto = require('crypto');

// A stable shuffle: same cohort, same result, but not alphabetical (so the
// same students do not always lose ties).
const order = (id) => crypto.createHash('sha1').update(String(id)).digest('hex');
const byOrder = (a, b) => (order(a) < order(b) ? -1 : 1);

function matchTeams({ students, prefs, proposals, projects, responded = [], teamSize = 5, minTeamSize = 3, teamsPerProject, balanceBoards = false }) {
  const size = Math.max(2, teamSize);
  const min = Math.min(size, Math.max(1, minTeamSize));
  const everyone = [...new Set(students)].sort(byOrder);
  const inCohort = new Set(everyone);
  const projectIds = projects.map((p) => p.id);
  const projectById = new Map(projects.map((p) => [p.id, p]));

  // Only preferences for projects that still exist, ranked.
  const prefOf = new Map();
  for (const uid of everyone) {
    const list = (prefs[uid] || [])
      .filter((p) => projectById.has(p.projectId))
      .sort((a, b) => a.rank - b.rank)
      // Keep the student's own rank (1st/2nd/3rd) even if an earlier choice
      // was a project that is not in the team pool.
      .map((p) => ({ projectId: p.projectId, rank: p.rank, proposalId: p.proposalId || null }));
    prefOf.set(uid, list);
  }
  const answered = new Set(responded);
  const responders = everyone.filter((u) => prefOf.get(u).length || answered.has(u));
  const nonResponders = everyone.filter((u) => !prefOf.get(u).length && !answered.has(u));

  const autoCap = Math.max(1, Math.ceil(everyone.length / size / Math.max(1, projects.length)) + 1);
  const defaultCap = teamsPerProject > 0 ? teamsPerProject : autoCap;
  const capLeft = new Map(projects.map((p) => [p.id, p.maxTeams > 0 ? p.maxTeams : defaultCap]));

  const teams = [];
  const teamOf = new Map(); // userId → team
  const rankFor = (uid, projectId) => {
    const hit = prefOf.get(uid).find((p) => p.projectId === projectId);
    return hit ? hit.rank : 0;
  };
  const add = (team, uid, proposalId = null) => {
    team.members.push({ userId: uid, matchedRank: rankFor(uid, team.projectId), proposalId });
    teamOf.set(uid, team);
  };
  const openTeam = (projectId, kind = 'MATCHED') => {
    const t = { projectId, kind, members: [] };
    teams.push(t);
    capLeft.set(projectId, (capLeft.get(projectId) || 0) - 1);
    return t;
  };
  const roomIn = (t) => size - t.members.length;

  // Mentor boards: each takes about the same number of teams.
  const boardOf = (projectId) => String(projectById.get(projectId).board || '').trim().toLowerCase();
  // Projects with no board are outside the balancing (no cap of their own).
  const boards = [...new Set(projects.map((p) => boardOf(p.id)).filter(Boolean))];
  const balancing = balanceBoards && boards.length > 1;
  const boardCap = balancing ? Math.ceil(Math.ceil(everyone.length / size) / boards.length) : Infinity;
  const boardLoad = (projectId) => {
    if (!balancing) return 0;
    const b = boardOf(projectId);
    return teams.filter((t) => boardOf(t.projectId) === b).length;
  };
  const boardRoom = (projectId) => (boardOf(projectId) ? boardCap - boardLoad(projectId) : Infinity);
  const canOpen = (projectId) => capLeft.get(projectId) > 0 && boardRoom(projectId) > 0;
  const teamsOn = (projectId) => teams.filter((t) => t.projectId === projectId && t.kind === 'MATCHED');
  // Fullest first, so teams reach 5 rather than many sitting at 3.
  const withRoom = (projectId, need = 1) => teamsOn(projectId)
    .filter((t) => roomIn(t) >= need)
    .sort((a, b) => b.members.length - a.members.length);
  const unplaced = (list) => list.filter((u) => !teamOf.has(u));
  // A team left below the minimum because every other team is full borrows
  // from full teams of the same kind — same project first, and never a
  // member who came in with a proposed team.
  const topUp = (team, kind) => {
    while (team.members.length < min) {
      const donors = teams
        .filter((t) => t !== team && t.kind === kind && t.members.length > min)
        .sort((a, b) => (a.projectId === team.projectId ? 0 : 1) - (b.projectId === team.projectId ? 0 : 1)
          || b.members.length - a.members.length);
      let moved = false;
      for (const d of donors) {
        const pick = d.members
          .filter((m) => !m.proposalId)
          .sort((a, b) => rankFor(b.userId, team.projectId) - rankFor(a.userId, team.projectId) || (b.matchedRank || 9) - (a.matchedRank || 9))[0];
        if (!pick) continue;
        d.members.splice(d.members.indexOf(pick), 1);
        add(team, pick.userId);
        moved = true;
        break;
      }
      if (!moved) return;
    }
  };

  // 1. Proposed teams. Bigger and better-ranked groups first.
  const groups = proposals
    .map((p) => ({ ...p, members: [...new Set(p.members)].filter((u) => inCohort.has(u)) }))
    .filter((p) => projectById.has(p.projectId) && p.members.length >= 2)
    .map((p) => ({
      ...p,
      score: p.members.reduce((s, u) => s + (rankFor(u, p.projectId) || 9), 0) / p.members.length,
    }))
    .sort((a, b) => b.members.length - a.members.length || a.score - b.score || byOrder(a.id, b.id));
  for (const g of groups) {
    const free = unplaced(g.members).slice(0, size);
    if (free.length < 2) continue; // what is left of it goes in as individuals
    let team = withRoom(g.projectId, free.length)[0];
    if (!team && canOpen(g.projectId)) team = openTeam(g.projectId);
    if (!team) continue;
    for (const u of free) add(team, u, g.id);
  }

  // Anyone still free tries the teams with room on their preferred projects,
  // best rank first.
  const sweep = () => {
    for (const u of unplaced(responders)) {
      for (const p of prefOf.get(u)) {
        const t = withRoom(p.projectId)[0];
        if (t) { add(t, u); break; }
      }
    }
  };

  // 2. Rank by rank: top up teams on the project, then open new teams only
  // when there are enough students to make one of at least `min`.
  const maxRank = Math.max(0, ...responders.map((u) => prefOf.get(u).length));
  for (let r = 1; r <= maxRank; r += 1) {
    const want = new Map();
    for (const u of unplaced(responders)) {
      const p = prefOf.get(u)[r - 1];
      if (!p) continue;
      if (!want.has(p.projectId)) want.set(p.projectId, []);
      want.get(p.projectId).push(u);
    }
    for (const [projectId, list] of want) {
      let queue = unplaced(list);
      for (const t of withRoom(projectId)) {
        while (queue.length && roomIn(t) > 0) add(t, queue.shift());
      }
      const k = queue.length;
      let fresh = Math.floor(k / size) + (k % size >= min ? 1 : 0);
      fresh = Math.min(fresh, Math.max(0, capLeft.get(projectId)), Math.max(0, boardRoom(projectId)));
      for (let i = 0; i < fresh; i += 1) {
        const t = openTeam(projectId);
        while (queue.length && roomIn(t) > 0) add(t, queue.shift());
      }
    }
    sweep();
  }

  // 3. Teams that never reached the minimum are broken up; their members
  // get another go at their preferences.
  for (const t of [...teams]) {
    if (t.kind === 'MATCHED' && t.members.length < min) {
      for (const m of t.members) teamOf.delete(m.userId);
      teams.splice(teams.indexOf(t), 1);
      capLeft.set(t.projectId, capLeft.get(t.projectId) + 1);
    }
  }
  sweep();

  // Responders none of whose choices had room: prefer a team in the same
  // domain as one of their choices, then whichever team is nearest to full.
  for (const u of unplaced(responders)) {
    const domains = new Set(prefOf.get(u).map((p) => (projectById.get(p.projectId).domain || '').toLowerCase()).filter(Boolean));
    const open = teams.filter((t) => t.kind === 'MATCHED' && roomIn(t) > 0)
      .sort((a, b) => {
        const da = domains.has((projectById.get(a.projectId).domain || '').toLowerCase()) ? 0 : 1;
        const db = domains.has((projectById.get(b.projectId).domain || '').toLowerCase()) ? 0 : 1;
        return da - db || b.members.length - a.members.length;
      });
    if (open[0]) add(open[0], u);
  }
  // Still nobody with room: new teams of their own, on their own choices
  // where possible, otherwise the project with the most room.
  const leftovers = unplaced(responders);
  // Where to put a new team nobody asked for: a project with room, on the
  // board with the fewest teams, then the project with the most room.
  const roomiest = () => [...projectIds].sort((a, b) => (capLeft.get(b) > 0) - (capLeft.get(a) > 0)
    || boardLoad(a) - boardLoad(b)
    || capLeft.get(b) - capLeft.get(a)
    || teamsOn(a).length - teamsOn(b).length)[0];
  for (const chunk of balancedChunks(leftovers, size)) {
    const tally = new Map();
    for (const u of chunk) for (const p of prefOf.get(u)) tally.set(p.projectId, (tally.get(p.projectId) || 0) + (4 - p.rank));
    const choice = [...tally.entries()].filter(([pid]) => canOpen(pid)).sort((a, b) => b[1] - a[1])[0];
    const t = openTeam(choice ? choice[0] : roomiest());
    for (const u of chunk) add(t, u);
    topUp(t, 'MATCHED');
  }

  // 4. Non-responders with non-responders, sizes as even as possible, on
  // the projects with the most room left.
  for (const chunk of balancedChunks(nonResponders, size)) {
    const t = openTeam(roomiest(), 'NON_RESPONDER');
    for (const u of chunk) add(t, u);
    topUp(t, 'NON_RESPONDER');
  }

  const teamsByBoard = {};
  for (const t of teams) {
    const b = String(projectById.get(t.projectId).board || '').trim() || '—';
    teamsByBoard[b] = (teamsByBoard[b] || 0) + 1;
  }
  return {
    teams,
    summary: {
      ...summarise({ teams, everyone, responders, nonResponders, groups, capLeft, size, min, defaultCap }),
      teamsByBoard,
      boardsBalanced: balancing,
    },
  };
}

// Split a list into the fewest groups of at most `size`, sizes differing by
// at most one: 12 → 4,4,4; 7 → 4,3; 6 → 3,3.
function balancedChunks(list, size) {
  if (!list.length) return [];
  const n = Math.ceil(list.length / size);
  const base = Math.floor(list.length / n);
  let extra = list.length % n;
  const out = [];
  let i = 0;
  for (let c = 0; c < n; c += 1) {
    const len = base + (extra > 0 ? 1 : 0);
    extra -= 1;
    out.push(list.slice(i, i + len));
    i += len;
  }
  return out;
}

function summarise({ teams, everyone, responders, nonResponders, groups, capLeft, size, min, defaultCap }) {
  const byRank = { 1: 0, 2: 0, 3: 0, other: 0 };
  const respSet = new Set(responders);
  const memberTeam = new Map();
  for (const t of teams) {
    for (const m of t.members) {
      memberTeam.set(m.userId, t);
      if (!respSet.has(m.userId)) continue;
      if (m.matchedRank >= 1 && m.matchedRank <= 3) byRank[m.matchedRank] += 1;
      else byRank.other += 1;
    }
  }
  const sizes = {};
  for (const t of teams) sizes[t.members.length] = (sizes[t.members.length] || 0) + 1;
  const intact = groups.filter((g) => {
    const t = memberTeam.get(g.members[0]);
    return t && t.projectId === g.projectId && g.members.every((u) => memberTeam.get(u) === t);
  }).length;
  return {
    students: everyone.length,
    responders: responders.length,
    nonResponders: nonResponders.length,
    placed: memberTeam.size,
    teams: teams.length,
    teamSizes: sizes,
    byRank,
    proposals: groups.length,
    proposalsIntact: intact,
    teamSize: size,
    minTeamSize: min,
    teamsPerProject: defaultCap,
    overCapacity: [...capLeft.entries()].filter(([, c]) => c < 0).map(([id, c]) => ({ projectId: id, over: -c })),
  };
}

module.exports = { matchTeams, balancedChunks };
