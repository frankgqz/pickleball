"use client"
// The by-Court game log (Frank 2026-11-03): a flat log of submitted games —
// the round rows exist in storage but the UI never says "round".
// 2026-12-08: the history wears the by-round match-card style (Frank: "by
// court should use as much of the by round style for the history") with
// per-game edit + delete. Every match a round carries gets a card, so a
// by-round session opened in by-court mode reads correctly too.
import { useEffect, useState } from "react"
import { CompletedRound } from "@/components/Types"
import { getSessionList } from "@/app/actions"

type Props = {
  roundHistory: CompletedRound[]
  names: Record<string, string>
  sessionEnded?: boolean
  onEndSession?: () => void
  onEditRound?: (roundNumber: number, updatedMatches: CompletedRound["matches"]) => void
  onDeleteRound?: (roundNumber: number, sessionId: string) => void
  // the session dropdown (Frank 2026-12-08: "sessions should be a dropdown
  // box" - the by-round one-panel shape: sessions and games in one panel)
  userId?: string
  currentDbSessionId?: string
  sessionRefreshKey?: number
  onLoadSession?: (id: string) => void
  onContinueSession?: (id: string) => void
  onDeleteSession?: (id: string) => void
}

export default function GameLog({ roundHistory, names, sessionEnded, onEndSession, onEditRound, onDeleteRound, userId, currentDbSessionId, sessionRefreshKey, onLoadSession, onContinueSession, onDeleteSession }: Props) {
  const nameOf = (id: string) => names[id] || id.slice(0, 6)
  const [edit, setEdit] = useState<{ roundNumber: number; sessionId: string; matches: any[]; focus: string } | null>(null)
  // the session dropdown state (the by-round one-panel shape)
  const [sessions, setSessions] = useState<any[]>([])
  const [picked, setPicked] = useState<string>("")
  useEffect(() => {
    if (currentDbSessionId) setPicked(currentDbSessionId)
  }, [currentDbSessionId])
  useEffect(() => {
    if (!userId) return
    let alive = true
    getSessionList(userId)
      .then((r: any) => { if (alive && r.success) setSessions(r.sessions || []) })
      .catch(() => {})
    return () => { alive = false }
  }, [userId, sessionRefreshKey])
  const count = (s: any): number => {
    const ids = s.playerIds
    if (Array.isArray(ids)) return ids.length
    try { const q = JSON.parse(ids); return Array.isArray(q) ? q.length : 0 } catch { return 0 }
  }
  const [swapSel, setSwapSel] = useState<string | null>(null)
  // the by-round bye mechanic (Frank 2026-12-08): arm the bye chip, click a
  // game player - they trade (the bye joins the game, the player sits)
  const [pendingBye, setPendingBye] = useState<{ matchId: string; playerId: string } | null>(null)

  // newest game first; every match of every round gets a card
  const cards: { round: CompletedRound; match: any }[] = []
  for (const r of [...roundHistory].sort((a, b) => b.roundNumber - a.roundNumber)) {
    for (const m of r.matches || []) cards.push({ round: r, match: m })
  }

  const startEdit = (r: CompletedRound, m: any) => {
    setSwapSel(null)
    setEdit({ roundNumber: r.roundNumber, sessionId: r.sessionId, matches: JSON.parse(JSON.stringify(r.matches)), focus: m.id })
  }

  const armBye = (matchId: string, playerId: string) => {
    if (!edit) return
    setSwapSel(null)
    setPendingBye((p) => (p && p.playerId === playerId ? null : { matchId, playerId }))
  }

  // select-then-swap inside the game being edited - the app-wide interaction
  const clickChip = (playerId: string) => {
    if (!edit) return
    if (pendingBye) {
      const byePlayer = pendingBye.playerId
      const byeMatchId = pendingBye.matchId
      setPendingBye(null)
      setEdit((e) => {
        if (!e) return e
        return {
          ...e,
          matches: e.matches.map((x) => {
            if (x.id === e.focus) {
              const clone = { ...x, team1: [...x.team1], team2: [...x.team2] }
              const i1 = clone.team1.indexOf(playerId)
              const i2 = clone.team2.indexOf(playerId)
              if (i1 >= 0) clone.team1[i1] = byePlayer
              else if (i2 >= 0) clone.team2[i2] = byePlayer
              else return x
              return clone
            }
            if (x.id === byeMatchId) return { ...x, byePlayerId: playerId, team1: [playerId] }
            return x
          }),
        }
      })
      return
    }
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
        <button
          onClick={() => {
            if (sessionEnded && currentDbSessionId && onContinueSession) onContinueSession(currentDbSessionId)
            else if (!sessionEnded) onEndSession?.()
          }}
          disabled={sessionEnded ? !(currentDbSessionId && onContinueSession) : !onEndSession}
          className="role-quiet px-2 py-0.5 text-xs disabled:opacity-45"
        >
          {sessionEnded ? (currentDbSessionId && onContinueSession ? "continue" : "ended") : "end session"}
        </button>
      </div>
      {userId ? (
        <div className="flex items-center gap-1.5 mb-2">
          <select
            value={picked}
            onChange={(e) => {
              const id = e.target.value
              if (!id || id === currentDbSessionId) { setPicked(id); return }
              if (onLoadSession && confirm("Load this session?")) { setPicked(id); onLoadSession(id) }
              else setPicked(currentDbSessionId ?? "")
            }}
            className="flex-1 min-w-0 px-2 py-1.5 bg-muted-bg border border-line rounded-md text-xs text-text"
          >
            {!currentDbSessionId && <option value="">current session</option>}
            {[...sessions].reverse().map((s) => (
              <option key={s.id} value={s.id}>
                {(s.isEnded ? "\U0001F3C1" : "\U0001F3BE") + " " + (s.name || "session") + " \u00b7 " + new Date(s.createdAt).toLocaleDateString() + " \u00b7 " + count(s) + "p \u00b7 " + (s.rounds?.length ?? 0) + "g \u00b7 " + ((s.config as any)?.format === "COURT" ? "by court" : "by round")}
              </option>
            ))}
          </select>
          {onDeleteSession && picked && (
            <button
              onClick={() => { if (confirm("Delete this session and all its games? This cannot be undone.")) onDeleteSession(picked) }}
              title="delete this session"
              className="role-quiet px-2 py-1.5 text-xs shrink-0"
            >{"\U0001F5D1"}</button>
          )}
        </div>
      ) : (
        <div className="text-[10px] text-subtext mb-2">sign in to keep session history</div>
      )}
      {cards.length === 0 ? (
        <div className="text-xs text-subtext py-4 text-center">no games yet</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {cards.map(({ round: r, match: m }) => {
            const t = new Date(r.date)
            const ed = edit && edit.focus === m.id ? edit.matches.find((x) => x.id === m.id) : null
            const shown = ed ?? m
            if (shown.bye) {
              const byeId = shown.byePlayerId || (shown.team1 || [])[0] || ""
              return (
                <div key={`${r.roundNumber}-${m.id}`} className="rounded-lg border-2 border-line bg-muted-bg p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-subtext font-semibold w-7 shrink-0 text-center">{"\u2013"}</span>
                    <span
                      onClick={ed ? () => armBye(m.id, byeId) : undefined}
                      title={ed ? "click to arm - then click a player in a game to trade" : undefined}
                      className={"text-xs font-medium text-text truncate flex-1 h-7 flex items-center px-1.5 rounded-lg border-2 bg-muted-bg " + (ed ? "cursor-pointer border-line " : "border-transparent ") + (pendingBye?.playerId === byeId ? "ring-2 ring-accent" : "")}
                    >
                      {"\u{1F634}"} {nameOf(byeId)}
                    </span>
                    <span className="text-[11px] text-subtext shrink-0">bye {"\u00b7"} #{r.roundNumber}</span>
                  </div>
                </div>
              )
            }
            // the roster locks once there are scores next to the names
            const scoreLocked = !((shown.team1Score ?? 0) === 0 && (shown.team2Score ?? 0) === 0)
            return (
              // 2 rows; the actions float dead center over the 4 names
              // (Frank: "doesn't take up a row... like floating over")
              <div key={`${r.roundNumber}-${m.id}`} className="relative rounded-lg border-2 border-line bg-muted-bg p-2.5 grid grid-cols-[2.4rem_minmax(0,1fr)] gap-x-0.5 gap-y-1">
                <span className="self-start pt-2 text-[11px] text-text font-semibold leading-none">#{r.roundNumber}</span>
                <div className="flex items-center gap-1 min-w-0">
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    {shown.team1.map((id: string) => (
                      <span
                        key={id}
                        onClick={ed && !scoreLocked ? () => clickChip(id) : undefined}
                        title={ed ? (scoreLocked ? "scores lock the roster" : "click to select - click another to swap") : undefined}
                        className={"text-xs font-medium text-text truncate flex-1 min-w-0 h-7 flex items-center px-1.5 rounded-lg border-2 team-1 bg-muted-bg " + (ed && !scoreLocked ? "cursor-pointer " : "") + (swapSel === id || pendingBye?.playerId === id ? "ring-2 ring-accent" : "")}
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
                {/* the vs slot carries the time now (Frank 2026-12-08) */}
                <span className="self-center text-[10px] text-subtext leading-none whitespace-nowrap">{t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                <div className="flex items-center gap-1 min-w-0">
                  <div className="flex items-center gap-1 flex-1 min-w-0">
                    {shown.team2.map((id: string) => (
                      <span
                        key={id}
                        onClick={ed && !scoreLocked ? () => clickChip(id) : undefined}
                        title={ed ? (scoreLocked ? "scores lock the roster" : "click to select - click another to swap") : undefined}
                        className={"text-xs font-medium text-text truncate flex-1 min-w-0 h-7 flex items-center px-1.5 rounded-lg border-2 team-2 bg-muted-bg " + (ed && !scoreLocked ? "cursor-pointer " : "") + (swapSel === id || pendingBye?.playerId === id ? "ring-2 ring-accent" : "")}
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
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5">
                  {ed ? (
                    <>
                      <button onClick={() => { setEdit(null); setSwapSel(null); setPendingBye(null) }} className="role-quiet px-2 h-6 text-xs shrink-0 shadow-lg">{"\u2715"} cancel</button>
                      <button
                        onClick={() => { if (edit && onEditRound) onEditRound(edit.roundNumber, edit.matches); setEdit(null); setSwapSel(null); setPendingBye(null) }}
                        className="role-primary px-2 h-6 text-xs shrink-0 shadow-lg"
                      >{"\u2713"} save</button>
                      {onDeleteRound && (
                        <button
                          onClick={() => { if (confirm(`Delete game #${r.roundNumber}? This will recompute session standings.`)) onDeleteRound(r.roundNumber, r.sessionId) }}
                          className="role-danger px-2 h-6 text-xs shrink-0 shadow-lg"
                        >{"\U0001F5D1"}</button>
                      )}
                    </>
                  ) : (
                    onEditRound && (
                      <button onClick={() => startEdit(r, m)} className="role-quiet px-2 h-6 text-xs shrink-0 shadow-lg">edit</button>
                    )
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
