"use client"
// The by-Court game log (Frank 2026-11-03): a flat log of submitted games —
// the round rows exist in storage but the UI never says "round".
// 2026-12-08: the history wears the by-round match-card style (Frank: "by
// court should use as much of the by round style for the history") with
// per-game edit + delete. Every match a round carries gets a card, so a
// by-round session opened in by-court mode reads correctly too.
import { useState } from "react"
import { CompletedRound } from "@/components/Types"

type Props = {
  roundHistory: CompletedRound[]
  names: Record<string, string>
  sessionEnded?: boolean
  onEndSession?: () => void
  onEditRound?: (roundNumber: number, updatedMatches: CompletedRound["matches"]) => void
  onDeleteRound?: (roundNumber: number, sessionId: string) => void
}

export default function GameLog({ roundHistory, names, sessionEnded, onEndSession, onEditRound, onDeleteRound }: Props) {
  const nameOf = (id: string) => names[id] || id.slice(0, 6)
  const [edit, setEdit] = useState<{ roundNumber: number; sessionId: string; matches: any[]; focus: string } | null>(null)
  const [swapSel, setSwapSel] = useState<string | null>(null)

  // newest game first; every match of every round gets a card
  const cards: { round: CompletedRound; match: any }[] = []
  for (const r of [...roundHistory].sort((a, b) => b.roundNumber - a.roundNumber)) {
    for (const m of r.matches || []) cards.push({ round: r, match: m })
  }

  const startEdit = (r: CompletedRound, m: any) => {
    setSwapSel(null)
    setEdit({ roundNumber: r.roundNumber, sessionId: r.sessionId, matches: JSON.parse(JSON.stringify(r.matches)), focus: m.id })
  }

  // select-then-swap inside the game being edited - the app-wide interaction
  const clickChip = (playerId: string) => {
    if (!edit) return
    if (!swapSel) { setSwapSel(playerId); return }
    if (swapSel === playerId) { setSwapSel(null); return }
    const a = swapSel
    setEdit((e) => {
      if (!e) return e
      return {
        ...e,
        matches: e.matches.map((x) => {
          if (x.id !== e.focus) return x
          const clone = { ...x, team1: [...x.team1], team2: [...x.team2] }
          const spot = (id: string): [number, number] => {
            const i = clone.team1.indexOf(id)
            return i >= 0 ? [1, i] : [2, clone.team2.indexOf(id)]
          }
          const [at, ai] = spot(a)
          const [bt, bi] = spot(playerId)
          if (ai < 0 || bi < 0) return x
          if (at === 1) clone.team1[ai] = playerId; else clone.team2[ai] = playerId
          if (bt === 1) clone.team1[bi] = a; else clone.team2[bi] = a
          return clone
        }),
      }
    })
    setSwapSel(null)
  }

  const setScore = (team: "team1Score" | "team2Score", value: string) => {
    setEdit((e) => e && ({
      ...e,
      matches: e.matches.map((x) => x.id === e.focus ? { ...x, [team]: value === "" ? undefined : parseInt(value) || 0 } : x),
    }))
  }

  return (
    <section className="bg-panel rounded-2xl shadow-xl p-3">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-sm font-semibold text-text">Games</h2>
        <button onClick={onEndSession} disabled={sessionEnded || !onEndSession} className="role-quiet px-2 py-0.5 text-xs disabled:opacity-45">
          {sessionEnded ? "ended" : "end session"}
        </button>
      </div>
      {cards.length === 0 ? (
        <div className="text-xs text-subtext py-4 text-center">no games yet</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {cards.map(({ round: r, match: m }) => {
            const t = new Date(r.date)
            const ed = edit && edit.focus === m.id ? edit.matches.find((x) => x.id === m.id) : null
            const shown = ed ?? m
            if (shown.bye) {
              return (
                <div key={`${r.roundNumber}-${m.id}`} className="rounded-lg border-2 border-line bg-muted-bg p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-subtext font-semibold w-7 shrink-0 text-center">{m.court ?? "\u2014"}</span>
                    <span className="text-xs font-medium text-text truncate flex-1">{"\u{1F634}"} {shown.byePlayerId ? nameOf(shown.byePlayerId) : "Unknown"}</span>
                    <span className="text-[11px] text-subtext">#{r.roundNumber}</span>
                  </div>
                </div>
              )
            }
            return (
              <div key={`${r.roundNumber}-${m.id}`} className="rounded-lg border-2 border-line bg-muted-bg p-2.5">
                <div className="grid grid-cols-[0.9rem_minmax(0,1fr)] gap-x-0.5">
                  <span className="self-start pt-2 text-[11px] text-subtext leading-none">{m.court ?? "\u2014"}</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      {shown.team1.map((id: string) => (
                        <span
                          key={id}
                          onClick={ed ? () => clickChip(id) : undefined}
                          title={ed ? "click to select - click another to swap" : undefined}
                          className={"text-xs font-medium text-text truncate flex-1 min-w-0 h-7 flex items-center px-1.5 rounded-lg border-2 team-1 bg-muted-bg " + (ed ? "cursor-pointer " : "") + (swapSel === id ? "ring-2 ring-accent" : "")}
                        >
                          {nameOf(id)}
                        </span>
                      ))}
                    </div>
                    {ed ? (
                      <input type="number" value={shown.team1Score ?? ""} onChange={(e) => setScore("team1Score", e.target.value)} placeholder="0"
                        className="w-11 shrink-0 h-7 px-1 text-center text-xs rounded-lg border-2 team-1 bg-muted-bg text-text no-spin" />
                    ) : (
                      <span className="w-8 shrink-0 text-right text-xs text-text">{shown.team1Score ?? "\u2013"}</span>
                    )}
                  </div>
                  <span className="self-center mt-1 -ml-1 text-[11px] text-subtext leading-none">vs</span>
                  <div className="flex items-center gap-1 min-w-0 mt-1">
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      {shown.team2.map((id: string) => (
                        <span
                          key={id}
                          onClick={ed ? () => clickChip(id) : undefined}
                          title={ed ? "click to select - click another to swap" : undefined}
                          className={"text-xs font-medium text-text truncate flex-1 min-w-0 h-7 flex items-center px-1.5 rounded-lg border-2 team-2 bg-muted-bg " + (ed ? "cursor-pointer " : "") + (swapSel === id ? "ring-2 ring-accent" : "")}
                        >
                          {nameOf(id)}
                        </span>
                      ))}
                    </div>
                    {ed ? (
                      <input type="number" value={shown.team2Score ?? ""} onChange={(e) => setScore("team2Score", e.target.value)} placeholder="0"
                        className="w-11 shrink-0 h-7 px-1 text-center text-xs rounded-lg border-2 team-2 bg-muted-bg text-text no-spin" />
                    ) : (
                      <span className="w-8 shrink-0 text-right text-xs text-text">{shown.team2Score ?? "\u2013"}</span>
                    )}
                  </div>
                  <span />
                  <div className="col-start-2 flex items-center gap-2 mt-1.5">
                    <span className="text-[11px] text-subtext flex-1 truncate">
                      #{r.roundNumber} {"\u00b7"} {t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {ed ? (
                      <>
                        <button onClick={() => { setEdit(null); setSwapSel(null) }} className="role-quiet px-2 h-6 text-xs shrink-0">{"\u2715"} cancel</button>
                        <button
                          onClick={() => { if (edit && onEditRound) onEditRound(edit.roundNumber, edit.matches); setEdit(null); setSwapSel(null) }}
                          className="role-primary px-2 h-6 text-xs shrink-0"
                        >{"\u2713"} save</button>
                      </>
                    ) : (
                      <>
                        {onEditRound && (
                          <button onClick={() => startEdit(r, m)} className="role-quiet px-2 h-6 text-xs shrink-0">edit</button>
                        )}
                        {onDeleteRound && (
                          <button
                            onClick={() => { if (confirm(`Delete game #${r.roundNumber}? This will recompute session standings.`)) onDeleteRound(r.roundNumber, r.sessionId) }}
                            className="role-danger px-2 h-6 text-xs shrink-0"
                          >delete</button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
