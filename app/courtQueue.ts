// The by-Court queue: pure state transitions (Frank's rules, 2026-11-03).
// The UI drives these; persistence = submitted games via saveRound rows.
import {
  CourtConfig,
  CourtPlayer,
  ScoreWhy,
  joinOffset,
  pickCourt,
  standingScore,
  scoreOf,
} from "./courtEngine"

export type QueueState = {
  players: Record<string, CourtPlayer>
  sitting: Record<string, number> // id -> frozen wait ms (clock paused)
  onCourt: Record<number, { ids: string[]; startedAt: number }> // court -> claim
}

export function emptyQueue(): QueueState {
  return { players: {}, sitting: {}, onCourt: {} }
}

const activePlayers = (s: QueueState) =>
  Object.keys(s.players).filter((id) => !isSitting(s, id) && !Object.values(s.onCourt).some((c) => c.ids.includes(id)))

/** a joiner enters at the pool's history mean (Frank: ratio 1.0); their
 *  wait clock starts at join. */
/** sitting = the KEY is present in the map; the value is the frozen bank
 *  of wait-milliseconds and 0 is a legal value - so NEVER test truthiness,
 *  test PRESENCE. (A sitter with no banked wait - right after a join or a
 *  game - stores 0 and sailed through every `!sitting[id]` check.) */
export function isSitting(s: QueueState, id: string): boolean {
  return s.sitting[id] !== undefined
}

/** the join credit for a pass: the pre-pass pool's mean history + the
 *  catch-up bonus (only once the pack has history — at session start
 *  nobody is late, so the credit is 0 for all). */
export function joinCredit(s: QueueState, now: number, cfg: CourtConfig, courts: number): number {
  return joinOffset(activePlayers(s).map((pid) => s.players[pid]), now, cfg, { courts })
}

export function joinQueue(s: QueueState, id: string, dupr: number, now: number, cfg: CourtConfig, courts: number, credit?: number): QueueState {
  // credit = the caller's ONE-PASS join credit (computed against the pool
  // as it was BEFORE the pass) - without it a bulk restore chains the
  // offsets and the first-joined player gets none (Frank 2026-11-26)
  const pool = activePlayers(s).map((pid) => s.players[pid])
  const offset = credit ?? joinOffset(pool, now, cfg, { courts })
  return {
    ...s,
    players: {
      ...s.players,
      [id]: { id, dupr, gamesPlayed: 0, minutesPlayed: 0, waitSince: now, creditedCycles: 0, scoreOffset: offset, lastGameFaces: [] },
    },
  }
}

/** sit = the clock freezes at its current value; back = it resumes where it
 *  stopped (the pre-sit wait is banked, not lost). */
// The waiting ladder (Frank 2026-11-25): every free player's live queue
// score, next-on-court first. It is the pick's own sort key shown negated,
// so bigger = sooner at a glance, and it ticks with the clock (the waited
// minutes carry the strongest per-minute weight). The pick builds the
// quartet around whoever tops this ladder.
export function waitingList(state: QueueState, cfg: CourtConfig, now: number) {
  const busy = new Set(Object.values(state.onCourt).flatMap((c) => c.ids));
  const pool = Object.values(state.players).filter(
    (p) => !isSitting(state, p.id) && !busy.has(p.id)
  );
  const ctx = {
    courts: Object.keys(state.onCourt).length,
    activePlayers: pool.length,
    formingDuprAvg: null,
  };
  type WaitRow = {
    id: string
    score: number
    waitMin: number
    games: number
    minutesPlayed: number
    cycles: number
    dupr: number
    fit: number | null
    why: ScoreWhy
    fitWhy: ScoreWhy | null
    fitNote: string
    fitAvg: number | null
  }
  const rows: WaitRow[] = pool
    .map((p) => {
      const why = scoreOf(p, now, cfg, ctx);
      return {
        id: p.id,
        // the pick's own slot-1 cost (lower = sooner); the panel shows
        // the GAP to the next in line (0 = next up, higher = later)
        score: why.score,
        waitMin: Math.max(0, Math.floor((now - p.waitSince) / 60000)),
        games: p.gamesPlayed,
        minutesPlayed: p.minutesPlayed,
        cycles: p.creditedCycles,
        dupr: p.dupr,
        fit: null,
        why,
        fitWhy: null,
        fitNote: "",
        fitAvg: null,
      };
    })
    .sort((a, b) => a.score - b.score);

  // FIT (Frank 2026-11-25): the score AT THE STEP THAT DECIDED them - the
  // pick is a lock-sequence (slot 2 vs the anchor alone, slot 3 vs the
  // two-player average, slot 4 vs three), so the anchor-only view could
  // disagree with the pick. Each row shows the number from its own decisive
  // step: the picked three their entry score, the rest the final step.
  const steps = suggest(state, now, cfg, Object.keys(state.onCourt).length);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const place = ["anchor", "2nd", "3rd", "4th"];
  // the forming court's average at each step (Frank 2026-11-26: the fit is
  // the DUPR-dependent number - the parity pulls toward THIS average, which
  // grows as the court fills, not just the anchor's rating)
  const lockedDuprs: number[] = [];
  let lastAvg: number | null = null;
  steps.forEach((step, i) => {
    const winner = step[0];
    const row = byId.get(winner.id);
    const avg = lockedDuprs.length
      ? lockedDuprs.reduce((a, b) => a + b, 0) / lockedDuprs.length
      : null;
    if (i === steps.length - 1) lastAvg = avg;
    if (row && i > 0) {
      row.fitWhy = winner;
      row.fit = winner.score;
      row.fitNote = `picked ${place[i]}`;
      row.fitAvg = avg;
    }
    lockedDuprs.push(state.players[winner.id].dupr);
  });
  const last = steps[steps.length - 1] ?? [];
  for (const cand of last) {
    const row = byId.get(cand.id);
    if (row && row.fitWhy === null) {
      row.fitWhy = cand;
      row.fit = cand.score;
      row.fitNote = "the last step";
      row.fitAvg = lastAvg;
    }
  }
  return rows;
}

/** the quartet the engine will actually send to the next free court: slot 1
 *  is the queue head, slots 2-4 are the fit picks around them. */
export function nextQuartet(state: QueueState, cfg: CourtConfig, now: number): string[] {
  const busy = new Set(Object.values(state.onCourt).flatMap((c) => c.ids));
  const pool = Object.values(state.players).filter(
    (p) => !isSitting(state, p.id) && !busy.has(p.id)
  );
  const steps = suggest(state, now, cfg, Object.keys(state.onCourt).length);
  return steps.map((s) => s[0].id);
}

export function toggleSit(s: QueueState, id: string, now: number): QueueState {
  const p = s.players[id]
  if (!p) return s
  if (isSitting(s, id)) {
    const frozen = s.sitting[id]
    const sitting = { ...s.sitting }
    delete sitting[id]
    return { ...s, sitting, players: { ...s.players, [id]: { ...p, waitSince: now - frozen } } }
  }
  return { ...s, sitting: { ...s.sitting, [id]: now - p.waitSince }, players: { ...s.players, [id]: { ...p, waitSince: now } } }
}

/** the engine's pick for one court + the full why-steps (the 3rd/4th picks
 *  carry the dup-last math as the court fills). */
export function suggest(s: QueueState, now: number, cfg: CourtConfig, courts: number) {
  const pool = activePlayers(s).map((pid) => s.players[pid])
  return pickCourt(pool, now, cfg, { courts })
}

/** the claim: the picked players leave the queue and the court freezes. */
export function claimCourt(s: QueueState, court: number, ids: string[], now: number): QueueState {
  return { ...s, onCourt: { ...s.onCourt, [court]: { ids, startedAt: now } } }
}

/** the undo of a claim (Frank 2026-11-26): exactly invertible - a claim
 *  touches no ledger, the four's scores and waits are untouched, so
 *  releasing puts them back with their waits still counting. */
export function unclaimCourt(s: QueueState, court: number): QueueState {
  const onCourt = { ...s.onCourt }
  delete onCourt[court]
  return { ...s, onCourt }
}

/** Replay the saved ledger into the queue rows (session restore, Frank
 *  2026-11-26) - so the pick engine remembers who played/sat before a
 *  refresh. Mirrors submitGame's row updates exactly, with ABSOLUTE sets
 *  (idempotent: a double render cannot double-count). Legacy matches
 *  saved without a duration count as 0 minutes (no invented data). */
export function restoreFromRounds(
  s: QueueState,
  rounds: { date: string; matches: { team1: string[]; team2: string[]; durationMin?: number }[]; sittingOut: string[] }[],
  players: { id: string; dupr: number }[]
): QueueState {
  const rows: Record<string, CourtPlayer> = {};
  for (const p of players) {
    // the ledger speaks for games/minutes/sits/faces - but NOT for the live
    // wait clock of a player with no games, nor for join credits. Keep those
    // from the existing row so the replay is safe to RE-RUN mid-session (the
    // refresh restore + the edit/delete fix, Frank 2026-12-08). A page
    // reload starts with an empty queue = nothing to keep = the credits
    // reset to 0 there by design.
    const prev = s.players[p.id];
    rows[p.id] = {
      id: p.id, dupr: p.dupr, gamesPlayed: 0, minutesPlayed: 0,
      waitSince: prev?.waitSince ?? Date.now(),
      creditedCycles: 0,
      scoreOffset: prev?.scoreOffset ?? 0,
      lastGameFaces: [],
    };
  }
  for (const r of rounds) {
    const t = Date.parse(r.date);
    for (const m of r.matches) {
      const four = [...m.team1, ...m.team2];
      for (const id of four) {
        const row = rows[id];
        if (!row) continue;
        row.gamesPlayed += 1;
        row.minutesPlayed += m.durationMin ?? 0;
        if (!isNaN(t)) row.waitSince = t;
        row.lastGameFaces = four.filter((x) => x !== id);
      }
      for (const id of r.sittingOut) {
        const row = rows[id];
        if (row) row.creditedCycles += 1;
      }
    }
  }
  return { ...s, players: { ...s.players, ...rows } };
}

/** a submitted game: the four re-enter wanting to play, histories update,
 *  and everyone sitting earns one credited cycle (they sat through it). */
export function submitGame(
  s: QueueState,
  court: number,
  durationMin: number,
  now: number
): QueueState {
  const claim = s.onCourt[court]
  if (!claim) return s
  const players = { ...s.players }
  for (const id of claim.ids) {
    const p = players[id]
    players[id] = {
      ...p,
      gamesPlayed: p.gamesPlayed + 1,
      minutesPlayed: p.minutesPlayed + durationMin,
      waitSince: now,
      lastGameFaces: claim.ids.filter((x) => x !== id),
    }
  }
  const sitting = { ...s.sitting }
  for (const id of Object.keys(sitting)) {
    players[id] = { ...players[id], creditedCycles: players[id].creditedCycles + 1 }
    sitting[id] = sitting[id] // frozen wait unchanged
  }
  const onCourt = { ...s.onCourt }
  delete onCourt[court]
  return { players, sitting, onCourt }
}

export { standingScore }

// SWAP (Frank 2026-12-08: "by courts, allow players to be swapped around just
// like by round") - select-then-swap moves people between courts and the pool.
// ids swap POSITIONS so the team slots keep their shape. A pool player must be
// active (not sitting) and not already busy; both-pool swaps are a no-op.
export function swapCourtSlots(
  q: QueueState,
  a: { court: number | null; id: string },
  b: { court: number | null; id: string }
): QueueState {
  if (a.court === null && b.court === null) return q
  const onCourt: typeof q.onCourt = {}
  for (const k of Object.keys(q.onCourt)) {
    const c = q.onCourt[Number(k)]
    onCourt[Number(k)] = { ...c, ids: [...c.ids] }
  }
  const idsOf = (court: number) => onCourt[court]?.ids ?? []
  const busy = new Set(Object.values(onCourt).flatMap((c) => c.ids))
  const poolOk = (id: string) => !!q.players[id] && !busy.has(id) && !isSitting(q, id)
  const slot = (court: number | null, id: string) => (court === null ? -1 : idsOf(court).indexOf(id))

  const aSlot = slot(a.court, a.id)
  const bSlot = slot(b.court, b.id)
  if (a.court !== null && aSlot < 0) return q
  if (b.court !== null && bSlot < 0) return q
  if (a.court !== null && b.court !== null) {
    idsOf(a.court)[aSlot] = b.id
    idsOf(b.court)[bSlot] = a.id
  } else if (a.court !== null) {
    if (!poolOk(b.id)) return q
    idsOf(a.court)[aSlot] = b.id
  } else {
    if (!poolOk(a.id)) return q
    idsOf(b.court as number)[bSlot] = a.id
  }
  return { ...q, onCourt }
}
