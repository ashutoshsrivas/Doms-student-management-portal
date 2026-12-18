// Even out the number of teams each mentor board looks after by moving whole
// projects (with their teams) from the busiest board to the quietest one.
// Pure function: takes [{ id, code, board, teams }] and returns the moves.
// Projects with no board, or no teams, never move.
function evenBoards(projects) {
  const where = new Map(projects.filter((p) => p.board).map((p) => [p.id, p.board]));
  const boards = [...new Set(where.values())].sort();
  const load = () => {
    const m = new Map(boards.map((b) => [b, 0]));
    projects.forEach((p) => { if (where.has(p.id)) m.set(where.get(p.id), m.get(where.get(p.id)) + (p.teams || 0)); });
    return m;
  };
  const before = Object.fromEntries(load());
  for (let i = 0; boards.length > 1 && i < 200; i++) {
    const l = load();
    const sorted = [...l.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const [heavy, hi] = sorted[0];
    const [light, lo] = sorted[sorted.length - 1];
    const gap = hi - lo;
    if (gap <= 1) break;
    // A project whose team count is below the gap narrows it; the one
    // closest to half the gap narrows it most.
    const pick = projects
      .filter((p) => where.get(p.id) === heavy && p.teams > 0 && p.teams < gap)
      .sort((a, b) => Math.abs(a.teams - gap / 2) - Math.abs(b.teams - gap / 2) || (a.board === heavy ? -1 : 1) - (b.board === heavy ? -1 : 1) || a.code.localeCompare(b.code))[0];
    if (!pick) break;
    where.set(pick.id, light);
  }
  const moves = projects
    .filter((p) => where.has(p.id) && where.get(p.id) !== p.board)
    .map((p) => ({ projectId: p.id, code: p.code, teams: p.teams, from: p.board, to: where.get(p.id) }))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  return { before, after: Object.fromEntries(load()), moves };
}

module.exports = { evenBoards };
