"use client"
// The by-Court rolling surface (Frank 2026-11-03): courts fill from the queue
// the moment they free up; every pick carries its why; grey = thin pool.
import { useEffect, useState } from "react"
import PairingStrip, { PairingEntry } from "@/components/PairingStrip"
import { CourtConfig, CourtPlayer, ScoreWhy, pickCourt, splitTeams, whyLine } from "@/app/courtEngine"
import { QueueState , isSitting } from "@/app/courtQueue"

export type PairingSeen = {
  court: number
  ids: string[]
  why: string
  anchorId: string
  at: number
}

type Props = {
  swapSel: { court: number | null; id: string } | null;
  onSwapClick: (court: number | null, id: string) => void;
  queue: QueueState
  names: Record<string, string>
  cfg: CourtConfig
  pairMap?: Record<string, string>
  venueCap: number
  strip?: PairingEntry[]
  sessionEnded?: boolean
  onClaim: (court: number, ids: string[]) => void
  onUndoClaim?: (court: number) => void
  onSubmit: (court: number, team1: string[], team2: string[], s1: number, s2: number, durationMin: number) => void
  onPairingsSeen?: (seen: PairingSeen[]) => void
  onRefresh?: () => void
}

type Suggestion = { four: CourtPlayer[]; steps: ScoreWhy[][]; available: number }

function usePairingCapture(key: string, seen: PairingSeen[], onPairingsSeen?: (seen: PairingSeen[]) => void) {
  useEffect(() => {
    if (key && onPairingsSeen) onPairingsSeen(seen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export default function CourtRolling({ queue, names, cfg, pairMap, venueCap, strip, sessionEnded, onClaim, onUndoClaim, onSubmit, onPairingsSeen, swapSel, onSwapClick, onRefresh }: Props) {
  const [scores, setScores] = useState<Record<string, string>>({})
  // undo asks once (Frank 2026-12-08): the lane shows a confirm button
  const [undoArm, setUndoArm] = useState<number | null>(null)
  const now = Date.now()
  const claimed = queue.onCourt

  // the free pool: not sitting, not claimed
  const busy = new Set(Object.values(claimed).flatMap((c) => c.ids))
  const pool = Object.values(queue.players).filter((p) => !isSitting(queue, p.id) && !busy.has(p.id))

  // courts = floor(not-sitting / 4), capped at the venue, never fewer than the claimed
  const notSitting = Object.keys(queue.players).filter((id) => !isSitting(queue, id)).length
  const courtCount = Math.min(venueCap, Math.max(Object.keys(claimed).length, Math.floor(notSitting / 4)))

  // the recent-pairings capture (Frank 2026-11-26): every quartet the cards
  // PROPOSE goes to the strip - the pairing that flashes by when a submit
  // lands stays claimable. Runs as an effect keyed on the quartet sets (the
  // parent owns the dedupe and the window).
  const busyNow = new Set(Object.values(claimed).flatMap((c) => c.ids))
  const freePool = Object.values(queue.players).filter((p) => !isSitting(queue, p.id) && !busyNow.has(p.id))
  const seen: PairingSeen[] = []
  {
    const rem = [...freePool]
    for (let court = 1; court <= courtCount && rem.length >= 4; court++) {
      if (claimed[court]) continue
      const steps = pickCourt(rem, now, cfg, { courts: Math.max(1, courtCount) })
      const four = steps.slice(0, 4).map((s) => rem.find((p) => p.id === s[0].id)!)
      const anchor = four.find((p) => p.id === steps[0][0].id)!
      const [teamA, teamB] = splitTeams(four, undefined, pairMap)
      const waitMin = (now - anchor.waitSince) / 60000
      seen.push({
        court,
        ids: four.map((p) => p.id),
        why: whyLine(waitMin, teamA, teamB),
        anchorId: anchor.id,
        at: now,
      })
      for (const p of four) rem.splice(rem.indexOf(p), 1)
    }
  }
  const seenKey = seen.map((s) => [...s.ids].sort().join(",")).join("|")
  usePairingCapture(seenKey, seen, onPairingsSeen)

  // sequential picks: each free court takes the best of what remains
  const suggestions: Record<number, Suggestion> = {}
  const remaining = [...pool]
  for (let court = 1; court <= courtCount; court++) {
    if (claimed[court] || remaining.length < 4) continue
    const steps = pickCourt(remaining, now, cfg, { courts: Math.max(1, courtCount) })
    const four = steps.slice(0, 4).map((s) => remaining.find((p) => p.id === s[0].id)!)
    suggestions[court] = { four, steps, available: remaining.length }
    for (const p of four) remaining.splice(remaining.indexOf(p), 1)
  }

  const nameOf = (id: string) => names[id] || id.slice(0, 6)

  return (
    <section className="bg-panel rounded-2xl shadow-xl p-3">
      <div className="flex items-baseline justify-between mb-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold text-text">Courts</h2>
          {onRefresh && (
            <button onClick={onRefresh} title="refresh the match timers" className="role-quiet px-2 py-0.5 text-xs">
              {"\u27F3"} time
            </button>
          )}
        </div>
        <span className="text-xs text-subtext">{pool.length} choosing</span>
      </div>

      {courtCount === 0 ? (
        <div className="text-xs text-subtext py-6 text-center">
          let people rest — {notSitting} in play, need 4+ choosing for a game
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {Array.from({ length: courtCount }, (_, i) => i + 1).map((court) => {
            const claim = claimed[court]
            const sug = suggestions[court]
            const s1 = scores[court + "-1"] ?? ""
            const s2 = scores[court + "-2"] ?? ""

            if (claim) {
              const p = claim.ids.map((id) => queue.players[id])
              // teams = the stored claim order (first two = team A) - a
              // within-court swap reorders these ids and must SHOW
              const teamA = p.slice(0, 2)
              const teamB = p.slice(2)
              const elapsed = Math.max(1, Math.round((now - claim.startedAt) / 60000))
              const setScore = (k: string, v: string) => setScores((prev) => ({ ...prev, [k]: v }))
              // roster locks once there are scores next to the names (Frank
              // 2026-12-08): 0-0 or empty = swappable, anything else = fixed
              const locked = !((s1 === "" || s1 === "0") && (s2 === "" || s2 === "0"))
              return (
                <div key={court} className="relative border-2 border-line rounded-lg p-2.5 grid grid-cols-[0.9rem_minmax(0,1fr)] gap-x-0.5 gap-y-1">
                  <span className="self-start pt-2.5 text-[11px] text-subtext leading-none">{court}</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      {teamA.map((x) => (
                        <span key={x.id} onClick={locked ? undefined : () => onSwapClick(court, x.id)} title={locked ? "scores lock the roster" : "click to select - click another to swap"}
                    className={"flex-1 min-w-0 h-8 truncate flex items-center rounded-lg px-2 border-2 team-1 bg-muted-bg text-text text-sm font-medium " + (locked ? "" : "cursor-pointer ") + (swapSel?.id === x.id ? "ring-2 ring-accent" : "")}>{nameOf(x.id)}</span>
                      ))}
                    </div>
                    <input type="number" value={s1} onChange={(e) => setScore(court + "-1", e.target.value)} placeholder="0"
                      className="w-11 shrink-0 h-8 px-1 text-center text-sm rounded-lg border-2 team-1 bg-muted-bg text-text no-spin" />
                  </div>
                  {/* where vs sat, the game timer now runs (Frank 2026-12-08) */}
                  <span className="self-center mt-1 -ml-1 text-[11px] text-subtext leading-none relative z-10">{elapsed}m</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      {teamB.map((x) => (
                        <span key={x.id} onClick={locked ? undefined : () => onSwapClick(court, x.id)} title={locked ? "scores lock the roster" : "click to select - click another to swap"}
                    className={"flex-1 min-w-0 h-8 truncate flex items-center rounded-lg px-2 border-2 team-2 bg-muted-bg text-text text-sm font-medium " + (locked ? "" : "cursor-pointer ") + (swapSel?.id === x.id ? "ring-2 ring-accent" : "")}>{nameOf(x.id)}</span>
                      ))}
                    </div>
                    <input type="number" value={s2} onChange={(e) => setScore(court + "-2", e.target.value)} placeholder="0"
                      className="w-11 shrink-0 h-8 px-1 text-center text-sm rounded-lg border-2 team-2 bg-muted-bg text-text no-spin" />
                  </div>
                  {/* the actions float dead center over the 4 names (Frank:
                  "doesn't take up a row... like floating over") */}
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5">
                    <button
                      onClick={() => onSubmit(court, teamA.map((x) => x.id), teamB.map((x) => x.id), parseInt(s1) || 0, parseInt(s2) || 0, elapsed)}
                      disabled={s1 === "" || s2 === "" || !!sessionEnded}
                      title={sessionEnded ? "Session ended \u2014 start a new one to play on" : undefined}
                      className="role-primary px-3 h-7 text-xs font-semibold shrink-0 disabled:opacity-45 shadow-lg"
                    >submit</button>
                    {onUndoClaim && (undoArm === court ? (
                      <>
                        <button
                          onClick={() => {
                            setUndoArm(null);
                            setScores((prev) => {
                              const next = { ...prev };
                              delete next[court + "-1"];
                              delete next[court + "-2"];
                              return next;
                            });
                            onUndoClaim(court);
                          }}
                          title="the four go back to the waiting ladder - nothing was recorded"
                          className="role-danger px-2.5 h-7 text-xs font-semibold shrink-0 shadow-lg"
                        >confirm undo</button>
                        <button onClick={() => setUndoArm(null)} className="role-quiet px-2 h-7 text-xs shrink-0 shadow-lg">{"\u2715"}</button>
                      </>
                    ) : (
                      <button onClick={() => setUndoArm(court)} className="role-quiet px-2.5 h-7 text-xs font-semibold shrink-0 shadow-lg">undo</button>
                    ))}
                  </div>
                </div>
              )
            }

            if (!sug) {
              return (
                <div key={court} className="border-2 border-dashed border-line rounded-lg p-2.5 text-center">
                  <span className="text-xs font-semibold text-text">Court {court}</span>
                  <div className="text-xs text-subtext mt-1">free — fun games welcome</div>
                </div>
              )
            }

            const [teamA, teamB] = splitTeams(sug.four, sug.steps[0][0].id, pairMap)
            const forced = sug.available === 4
            const thin = sug.available < 6
            return (
              // 2 rows; "we're on" floats dead center over the 4 names; the
              // thin-pool warning rides the floating strip's flank
              <div key={court}
                className={"relative rounded-lg p-2.5 border-2 grid grid-cols-[0.9rem_minmax(0,1fr)] gap-x-0.5 gap-y-1 " + (forced ? "border-line bg-panel opacity-70" : "border-line bg-muted-bg")}>
                <span className="self-start pt-2.5 text-[11px] text-subtext leading-none">{court}</span>
                <div className="flex items-center gap-1 min-w-0">
                  {teamA.map((x) => (
                    <span key={x.id} onClick={() => onSwapClick(null, x.id)} title="click to select - click another to swap"
                    className={"flex-1 min-w-0 h-8 truncate flex items-center rounded-lg px-2 border-2 team-1 bg-muted-bg text-text text-sm font-medium cursor-pointer" + (swapSel?.id === x.id ? " ring-2 ring-accent" : "")}>{nameOf(x.id)}</span>
                  ))}
                </div>
                {/* the vs slot (the by-round card language): "vs" before the
                game, the game timer in this same spot once it starts */}
                <span className="self-center mt-1 -ml-1 text-[11px] text-subtext leading-none relative z-10">vs</span>
                <div className="flex items-center gap-1 min-w-0">
                  {teamB.map((x) => (
                    <span key={x.id} onClick={() => onSwapClick(null, x.id)} title="click to select - click another to swap"
                    className={"flex-1 min-w-0 h-8 truncate flex items-center rounded-lg px-2 border-2 team-2 bg-muted-bg text-text text-sm font-medium cursor-pointer" + (swapSel?.id === x.id ? " ring-2 ring-accent" : "")}>{nameOf(x.id)}</span>
                  ))}
                </div>
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5">
                  <button onClick={() => {
                    // a fresh claim starts with empty score cells (Frank:
                    // the previous game's scores lingered in them)
                    setScores((prev) => {
                      const next = { ...prev };
                      delete next[court + "-1"];
                      delete next[court + "-2"];
                      return next;
                    });
                    onClaim(court, sug.four.map((x) => x.id));
                  }} disabled={!!sessionEnded}
                  title={sessionEnded ? "Session ended \u2014 start a new one to play on" : undefined}
                  className="role-primary px-3 h-7 text-xs font-semibold shrink-0 disabled:opacity-45 shadow-lg">we're on</button>
                  <span className="text-[10px] text-subtext">{forced ? "only 1 pairing \u2014 send it" : thin ? `thin pool \u2014 ${sug.available}` : ""}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {strip && strip.length > 0 && (
        <PairingStrip
          strip={strip}
          names={names}
          busyIds={busy}
          freeCourt={
            Array.from({ length: venueCap }, (_, i) => i + 1).find((c) => !claimed[c]) ?? null
          }
          onClaim={onClaim}
        />
      )}
    </section>
  )
}
