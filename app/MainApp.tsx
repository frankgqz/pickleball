"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import SettingsPanel from "@/components/SettingsPanel";
import PlayerDatabase from "@/components/PlayerDatabase";
import EventPool from "@/components/EventPool";
import CourtsPanel from "@/components/CourtsPanel";
import StandingsTable from "@/components/StandingsTable";
import RoundHistoryPanel from "@/components/RoundHistoryPanel";
import CourtRolling from "@/components/CourtRolling";
import WaitingPanel from "@/components/WaitingPanel";
import type { PairingEntry } from "@/components/PairingStrip";
import type { PairingSeen } from "@/components/CourtRolling";
import GameLog from "@/components/GameLog";
import { emptyQueue, joinQueue, joinCredit, restoreFromRounds, toggleSit, isSitting, claimCourt, unclaimCourt, submitGame, QueueState, swapCourtSlots, waitingList} from "@/app/courtQueue";
import { CourtConfig, COURT_DEFAULTS, standingScore, splitTeams } from "@/app/courtEngine";
import { CompletedRound, MatchFormat, Player, StandingsEntry } from "@/components/Types";
import { signIn, signOut } from "next-auth/react";
import { AuthHeader } from "@/components/AuthHeader";
import { ThemeToggle } from './ThemeToggle'
import { FeedbackForm } from '@/components/FeedbackForm'
import { loadSession, removeClubPlayer, getSessionList, endSession, deleteSession, getPlayersByIds, updateSession } from "@/app/actions";
 
// Hooks
import { useEventSession } from "@/components/hooks/useEventSession";
import { usePlayerDatabase } from "@/components/hooks/usePlayerDatabase";
import { useStandingsState } from "@/components/hooks/useStandingsState";
import { useMatchGeneration } from "@/components/hooks/useMatchGeneration";
import { createStandingsEntry, buildEntriesFromPlayers, calculateStandingsFromRounds, initializeSeeds } from "@/components/standingsUtils";

// Format constants
const PICK_PARTNER_FORMAT: MatchFormat = { type: "PICK_PARTNER", allowPartnerRepeat: false };
const FIXED_14V23_FORMAT: MatchFormat = { type: "FIXED_14V23", partnerLock: true };
const SOCIAL_FORMAT: MatchFormat = { type: "SOCIAL" };
const TEAMS_FORMAT: MatchFormat = { type: "TEAMS" };

export default function Page() {
  const [loading, setLoading] = useState(true);
  const wasAuthed = useRef(false);
  const [sessionRefreshKey, setSessionRefreshKey] = useState(0);
  const [sessionEnded, setSessionEnded] = useState(false);
  const { data: session, status: authStatus } = useSession();
  // @ts-ignore
  const userId = session?.user?.id;

  // ====== EVENT SESSION HOOK ======
  const [eventSessionState, eventSessionActions] = useEventSession();  // ← THIS LINE IS MISSING

  const { 
      updateConfig, 
      addRoundToHistory, 
      updateRoundInHistory, 
      deleteRoundFromHistory, 
      restartEvent,
      startNewSession,
    } = eventSessionActions;

  // NEW — add dbSessionId and startNewSession:
  const { 
      config, 
      currentSession, 
      roundHistory, 
      roundState, 
      currentRoundNumber,
      setRoundState,
      setRoundHistory,       // ← ADD
      setCurrentSession,    // ← ADD
      dbSessionId, 
      setDbSessionId,       // ← ADD
  } = eventSessionState;


  // ====== PLAYER DATABASE HOOK ======
  const [playerDbState, playerDbActions] = usePlayerDatabase(loading, setLoading, currentRoundNumber, config.lateJoinBonus);
  const { 
    allPlayers, 
    eventPool 
  } = playerDbState;
  const {
    loadPlayersFromDatabase,
    addNewPlayer,
    updateExistingPlayer,
    deleteExistingPlayer,
    fetchDuprForPlayer,
    addPlayerToEventPool,
    removePlayerFromEventPool,
    clearEventPool,
    togglePlayerSitting,
    resetPlayers,
    setAllPlayers,
    setEventPool,
  } = playerDbActions;

  // ====== STANDINGS STATE HOOK ======
  const [standingsState, standingsActions] = useStandingsState();
  const { 
    standings, 
    computedStandings, 
    setStandings 
  } = standingsState;

  // Every pool player owns a standings row. The by-court submit and by-round
  // processing WRITE INTO rows, so a pool with no rows showed "Add players
  // to see standings" forever (Frank's test pass, 2026-11-24). Add-only:
  // removal keeps its own action (removePlayerStandingsEntry).
  useEffect(() => {
    if (loading) return;
    setStandings((prev) => {
      const have = new Set(prev.map((e) => e.id));
      const missing = eventPool.filter((p: Player) => !have.has(p.id));
      if (missing.length === 0) return prev;
      return [...prev, ...missing.map((p: Player, i: number) => createStandingsEntry(p, prev.length + i, 1, 0))];
    });
  }, [eventPool, loading]);
  const { 
    toggleSortColumn, 
    recalculateStandingsFromHistory, 
    removePlayerStandingsEntry, 
    processMatchResults,
    regenerateByes 
  } = standingsActions;

  // ====== MATCH GENERATION HOOK ======


  const [, matchGenActions] = useMatchGeneration(
    eventPool, 
    standings, 
    config, 
    currentRoundNumber, 
    roundHistory, 
    roundState, 
    setRoundState, 
    () => regenerateByes(config.byeTopProtection, config.byeBonusTop)
  );

  // ============================================================
  // RECALCULATE SEEDS - based on DUPR position
  // ============================================================
  const recalculateSeedsByDupr = useCallback(() => {
    setStandings(prev => {
      // Sort by DUPR score (highest first)
      const sorted = [...prev].sort((a, b) => {
        const aScore = a.duprScore ?? 0;
        const bScore = b.duprScore ?? 0;
        return bScore - aScore;
      });

      // Recalculate seeds based on position
      return sorted.map((entry, index) => ({
        ...entry,
        seed: 1 + index * config.orderGap,
        // Reset seed adjustment when pool changes
        seedAdjustment: 0,
        orderHistory: entry.orderHistory.length > 0 
          ? entry.orderHistory 
          : [],
      }));
    });
  }, [config.orderGap, setStandings]);

  // ============================================================
  // ADD PLAYER TO POOL
  // ============================================================
  const addToPoolWithStandings = useCallback((player: Player, userId?: string) => {
    // Guard on POOL state (what the + button shows) — a standings-only
    // match must not dead-end the click (2026-10-07); stale entries heal below
    if (eventPool.find(p => p.id === player.id)) return;

    // Add player to pool
    // Late joiners (after round 1) get the lateJoinBonus in their byeMod
    const lateJoinBonus = currentRoundNumber > 1 ? config.lateJoinBonus : 0;
    addPlayerToEventPool(player, currentRoundNumber, lateJoinBonus);

    // Use manualDuprScore if available, otherwise duprScore (API fetched)
    const scoreToUse = player.manualDuprScore ?? player.duprScore ?? null;
    
    const newEntry: StandingsEntry = {
      id: player.id,
      name: player.name,
      duprId: player.duprId ?? null,
      duprScore: scoreToUse,
      seed: 0,
      seedAdjustment: 0,
      orderHistory: [],
      byeBase: -Math.random(),
      byeMod: lateJoinBonus,
      byeCount: 0,
      sitOutCount: 0,
      wins: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    };

    // Add to standings and recalculate all seeds by DUPR position
    setStandings(prev => {
      const updated = [...prev.filter(s => s.id !== player.id), newEntry];
      
      // Sort by DUPR score (highest first) - use duplexScore if available, otherwise manualDuprScore
      const sorted = updated.sort((a, b) => {
        const aScore = a.duprScore ?? 0;
        const bScore = b.duprScore ?? 0;
        return bScore - aScore;
      });

      // Recalculate seeds based on sorted position
      return sorted.map((entry, index) => ({
        ...entry,
        seed: 1 + index * config.orderGap,
      }));
    });
  }, [addPlayerToEventPool, eventPool, config.orderGap, setStandings]);

  // ============================================================
  // REMOVE PLAYER FROM POOL
  // ============================================================
  const removeFromPoolWithStandings = useCallback((playerId: string) => {
    removePlayerFromEventPool(playerId);
    removePlayerStandingsEntry(playerId);
  }, [removePlayerFromEventPool, removePlayerStandingsEntry]);

  // ============================================================
  // OTHER HANDLERS
  // ============================================================

  
  // round 1 must honor the configured Mode (this was the "pairs don't
  // populate on start round 1" bug — the button hardcoded FIXED_14V23)
  const resolveRoundFormat = useCallback((): MatchFormat => {
    const roundFmt = config.roundFormat || "FIXED_14V23";
    return roundFmt === "TEAMS" ? TEAMS_FORMAT : roundFmt === "SOCIAL" ? SOCIAL_FORMAT : roundFmt === "PICK_PARTNER" ? PICK_PARTNER_FORMAT : FIXED_14V23_FORMAT;
  }, [config.roundFormat]);

  // ---- Teams mode: pairing lives in config.pairMap (mutual, latest only)
  const handlePair = useCallback((a: string, b: string | null) => {
    const prev = config.pairMap || {};
    const next: Record<string, string> = { ...prev };
    delete next[a];
    if (prev[a] && next[prev[a]] === a) delete next[prev[a]];
    if (b) {
      delete next[b];
      if (prev[b] && next[prev[b]] === b) delete next[prev[b]];
      next[a] = b;
      next[b] = a;
    }
    updateConfig("pairMap", next);
  }, [config.pairMap, updateConfig]);

  // sit one = sit the pair (a pair plays or byes together)
  const toggleSittingPaired = useCallback((playerId: string) => {
    const partnerId = config.pairMap?.[playerId];
    const mutual = partnerId && config.pairMap?.[partnerId] === playerId ? partnerId : undefined;
    togglePlayerSitting(playerId);
    if (mutual) togglePlayerSitting(mutual);
  }, [config.pairMap, togglePlayerSitting]);

  // removal dissolves the pair (the pool shows the message)
  const removeFromPoolPaired = useCallback((playerId: string) => {
    const partnerId = config.pairMap?.[playerId];
    const mutual = partnerId && config.pairMap?.[partnerId] === playerId ? partnerId : undefined;
    if (mutual) {
      const next: Record<string, string> = { ...config.pairMap };
      delete next[playerId];
      delete next[mutual];
      updateConfig("pairMap", next);
    }
    removeFromPoolWithStandings(playerId);
  }, [config.pairMap, updateConfig, removeFromPoolWithStandings]);

  const startStandardRound = useCallback(async (format: MatchFormat) => {
      if (currentRoundNumber === 1) {
        regenerateByes(config.byeTopProtection, config.byeBonusTop);
        if (!dbSessionId && userId) {
          await startNewSession(userId, eventPool.map(p => p.id));
          setSessionEnded(false);
        }
      }
      matchGenActions.generateStandardMatches(format);
      // Keep standings in step at round start too (not just round submit/load)
      standingsActions.recalculateStandingsFromHistory(roundHistory, currentSession.sessionId, config, eventPool);
  }, [currentRoundNumber, config, regenerateByes, matchGenActions, dbSessionId, userId, eventPool, startNewSession, standingsActions, roundHistory, currentSession]);

  const startNextRound = useCallback(() => {
    if (config.format === "POOL_PLAY") {
      matchGenActions.generatePoolPlayMatches(config.poolFinals?.poolsCount || 2);
    } else {
      const roundFmt = config.roundFormat || "FIXED_14V23";
      const format: MatchFormat = roundFmt === "TEAMS" ? TEAMS_FORMAT : roundFmt === "SOCIAL" ? SOCIAL_FORMAT : roundFmt === "PICK_PARTNER" ? PICK_PARTNER_FORMAT : FIXED_14V23_FORMAT;
      startStandardRound(format);
    }
  }, [config, matchGenActions, startStandardRound]);

  const submitRoundResults = useCallback(() => {
    processMatchResults(roundState.matches, currentRoundNumber, config, eventPool);
    
    const completedRound: CompletedRound = {
      roundNumber: currentRoundNumber,
      date: new Date().toISOString(),
      format: roundState.format,
      matches: roundState.matches,
      sittingOut: eventPool.filter(p => p.isSitting).map(p => p.id),
      sessionId: currentSession.sessionId,
    };
    
    addRoundToHistory(completedRound);
    setSessionRefreshKey((k: number) => k + 1);
  }, [roundState, currentRoundNumber, config, eventPool, currentSession, processMatchResults, addRoundToHistory]);

  const vetoPlayerBye = useCallback((playerId: string) => {
    setStandings((prev: StandingsEntry[]) => prev.map((entry: StandingsEntry) => {
      if (entry.id === playerId) return { ...entry, byeMod: (entry.byeMod || 0) + 0.25 };
      return entry;
    }));
    const roundFmt = config.roundFormat || "FIXED_14V23";
    const format: MatchFormat = roundFmt === "TEAMS" ? TEAMS_FORMAT : roundFmt === "SOCIAL" ? SOCIAL_FORMAT : roundFmt === "PICK_PARTNER" ? PICK_PARTNER_FORMAT : FIXED_14V23_FORMAT;
    matchGenActions.generateStandardMatches(format);
  }, [config.roundFormat, matchGenActions, setStandings]);

  const [courtQueue, setCourtQueue] = useState<QueueState>(emptyQueue());

  // the recent-pairings strip (Frank 2026-11-26): the submit stands, the
  // pairing comes back - the last few proposed quartets stay claimable
  const [pairingStrip, setPairingStrip] = useState<PairingEntry[]>([]);
  const handlePairingsSeen = useCallback((seen: PairingSeen[]) => {
    setPairingStrip((prev) => {
      const next = [...seen.map((s) => ({ ...s, key: [...s.ids].sort().join(",") })), ...prev];
      const byKey = new Map<string, PairingEntry>();
      for (const entry of next) {
        if (!byKey.has(entry.key)) byKey.set(entry.key, entry);
      }
      return [...byKey.values()].slice(0, 8);
    });
  }, []);

  const handleRestartEvent = useCallback(() => {
    restartEvent();
    setCourtQueue(emptyQueue()); // by-Court: a restart is a clean ledger (verify pass 2026-11-04)
    // The pool is kept on restart — rehydrate standings from it instead of
    // leaving the table empty (Frank 2026-10-08: "the standings disappear")
    setStandings(initializeSeeds(buildEntriesFromPlayers(eventPool), config.orderGap));
    setSessionEnded(false);
  }, [restartEvent, setStandings, eventPool, config.orderGap, setCourtQueue]);

  const handleClearPool = useCallback(() => {
    clearEventPool(currentSession);
    setStandings([]);
  }, [clearEventPool, currentSession, setStandings]);

  // ---- by-Court mode (Frank 2026-11-03): the rolling queue ----
  const courtCfg = { ...COURT_DEFAULTS, ...(config as CourtConfig) };

  // The refresh restore includes the ladder (Frank 2026-12-08: "refresh
  // should still restore the data"): hydration rebuilt history + the pool,
  // but the queue rows started fresh - the pick engine's memory lives in the
  // ledger, so replay it into the rows once the rounds and pool have landed
  // (the DB self-heal refill counts too: the signature re-arms when the
  // rounds grow, and the replay is safe to re-run by design now).
  const restoreSigRef = useRef("");
  useEffect(() => {
    if (loading || config.format !== "COURT") return;
    const pool = eventPool as any[];
    const rounds = roundHistory.filter((r) => r.sessionId === currentSession.sessionId);
    if (pool.length === 0 || rounds.length === 0) return;
    const sig = `${currentSession.sessionId}:${rounds.length}:${pool.length}`;
    if (sig === restoreSigRef.current) return;
    restoreSigRef.current = sig;
    setCourtQueue((q) => restoreFromRounds(q, rounds as any, pool.map((p: any) => ({ id: p.id, dupr: p.duprScore ?? p.manualDuprScore ?? 3.0 }))));
  }, [loading, config.format, roundHistory, eventPool, currentSession.sessionId]);

  // pool <-> queue sync: joiners enter at the pool mean, leavers leave,
  // sits mirror the pool's isSitting (the engine's clock freezes with them)
  useEffect(() => {
    if (config.format !== "COURT") return;
    setCourtQueue((prev) => {
      let next: QueueState = { ...prev, players: { ...prev.players }, sitting: { ...prev.sitting } };
      let changed = false;
      // ONE credit per pass, from the pre-pass pool: a refresh restores the
      // whole pool in one pass = everyone gets the same (0) credit; a real
      // mid-session arrival gets the pool mean + bonus (Frank 2026-11-26)
      const credit = joinCredit(prev, Date.now(), courtCfg, config.courts || 6);
      for (const p of eventPool as any[]) {
        if (!next.players[p.id]) {
          const dupr = p.duprScore ?? p.manualDuprScore ?? 3.0;
          next = joinQueue(next, p.id, dupr, Date.now(), courtCfg, config.courts || 6, credit);
          changed = true;
        }
        const sitting = !!p.isSitting;
        if (sitting !== isSitting(next, p.id)) {
          next = toggleSit(next, p.id, Date.now());
          changed = true;
        }
      }
      for (const id of Object.keys(next.players)) {
        if (!(eventPool as any[]).some((p) => p.id === id)) {
          const players = { ...next.players }; delete players[id];
          const sitting = { ...next.sitting }; delete sitting[id];
          next = { ...next, players, sitting };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [eventPool, config.format]);

  const names: Record<string, string> = {};
  for (const p of allPlayers as any[]) names[p.id] = p.name;
  for (const p of eventPool as any[]) names[p.id] = p.name;

  const courtScore: Record<string, number> = {};
  if (config.format === "COURT") {
    const busyIds = new Set(Object.values(courtQueue.onCourt).flatMap((c) => c.ids));
    const activeCount = Object.keys(courtQueue.players).filter((id) => !isSitting(courtQueue, id) && !busyIds.has(id)).length;
    // the 0 thing (Frank 2026-12-08): the standings Score column shows the
    // GAP to the next on court - the same zero as the waiting ladder
    const nextUp = waitingList(courtQueue, courtCfg, Date.now())[0]?.score ?? 0;
    for (const p of Object.values(courtQueue.players)) {
      courtScore[p.id] = standingScore(p, Date.now(), courtCfg, { courts: config.courts || 6, activePlayers: Math.max(1, activeCount) }) - nextUp;
    }
  }

  const handleCourtClaim = useCallback((court: number, ids: string[]) => {
    // the court's teams are STORED in claim order (Frank 2026-12-08: swapping
    // within a court did nothing - splitTeams re-derived the same teams from
    // the set). First two = team A, last two = team B; reordering the ids
    // with the card's chip swap is then visible and real.
    const four = ids.map((id) => courtQueue.players[id]).filter(Boolean);
    const ordered = four.length === 4
      ? (() => { const [ta, tb] = splitTeams(four as any, ids[0], config.pairMap || {}); return [...ta.map((x: any) => x.id), ...tb.map((x: any) => x.id)]; })()
      : ids;
    setCourtQueue((q) => claimCourt(q, court, ordered, Date.now()));
  }, [courtQueue, config.pairMap]);

  // select-then-swap in by-court (Frank 2026-12-08) - the by-round
  // interaction: click one player, click another, they trade places
  const [swapSel, setSwapSel] = useState<{ court: number | null; id: string } | null>(null);
  // the courts refresh button (Frank 2026-12-08): the match timers read
  // Date.now() at render - this tick re-renders so they run again
  const [, setTimerTick] = useState(0);
  const handleSwapClick = useCallback((court: number | null, id: string) => {
    if (!swapSel) { setSwapSel({ court, id }); return; }
    if (swapSel.court === court && swapSel.id === id) { setSwapSel(null); return; }
    setCourtQueue((q) => swapCourtSlots(q, swapSel, { court, id }));
    setSwapSel(null);
  }, [swapSel]);

  const handleCourtSubmit = useCallback(async (court: number, team1: string[], team2: string[], s1: number, s2: number, durationMin: number) => {
    const gameNumber = roundHistory.length + 1;
    const match = { id: "game-" + gameNumber, court, team1, team2, team1Score: s1, team2Score: s2, durationMin };
    if (!dbSessionId && userId) {
      await startNewSession(userId, (eventPool as any[]).map((p) => p.id));
      setSessionEnded(false);
    }
    processMatchResults([match] as any, gameNumber, config, eventPool);
    const completedRound: CompletedRound = {
      roundNumber: gameNumber,
      date: new Date().toISOString(),
      format: { type: "FIXED_14V23" },
      matches: [match] as any,
      sittingOut: (eventPool as any[]).filter((p) => p.isSitting).map((p) => p.id),
      sessionId: currentSession.sessionId,
    };
    addRoundToHistory(completedRound);
    setSessionRefreshKey((k: number) => k + 1);
    setCourtQueue((q) => submitGame(q, court, durationMin, Date.now()));
  }, [roundHistory, config, eventPool, currentSession, processMatchResults, addRoundToHistory, dbSessionId, userId, startNewSession]);

  const handleEditRound = useCallback((roundNumber: number, updatedMatches: CompletedRound["matches"]) => {
    updateRoundInHistory(roundNumber, updatedMatches);
    // After updateRoundInHistory, we need to use the updated history
    // Create the new history array locally for recalculation
    const newHistory = roundHistory.map(r =>
      r.roundNumber === roundNumber && r.sessionId === currentSession.sessionId
        ? { ...r, matches: updatedMatches }
        : r
    );
    recalculateStandingsFromHistory(newHistory, currentSession.sessionId, config, eventPool);
    // the queue re-derives from the corrected ledger (the mid-session
    // edit gap: the live rows kept their stale numbers until reload)
    if (config.format === "COURT") {
      setCourtQueue((q) => restoreFromRounds(
        q,
        newHistory.filter(r => r.sessionId === currentSession.sessionId),
        (eventPool as any[]).map((p: any) => ({ id: p.id, dupr: p.duprScore ?? p.manualDuprScore ?? 3.0 }))
      ));
    }
  }, [updateRoundInHistory, roundHistory, currentSession, config, eventPool, recalculateStandingsFromHistory]);

  const handleDeleteRound = useCallback((roundNumber: number, sessionId: string) => {
    deleteRoundFromHistory(roundNumber, sessionId);
    if (sessionId === currentSession.sessionId) {
      const newHistory = roundHistory.filter(r => !(r.roundNumber === roundNumber && r.sessionId === sessionId));
      recalculateStandingsFromHistory(newHistory, sessionId, config, eventPool);
      // same replay as the edit path: the ladder re-derives from the ledger
      if (config.format === "COURT") {
        setCourtQueue((q) => restoreFromRounds(
          q,
          newHistory.filter(r => r.sessionId === sessionId),
          (eventPool as any[]).map((p: any) => ({ id: p.id, dupr: p.duprScore ?? p.manualDuprScore ?? 3.0 }))
        ));
      }
    }
  }, [deleteRoundFromHistory, roundHistory, currentSession, config, eventPool, recalculateStandingsFromHistory]);

  const handleRenameSession = async (newName: string) => {
    if (!dbSessionId) return { success: false };
    const r = await updateSession(dbSessionId, { name: newName });
    if (r.success) {
      setCurrentSession((prev: any) => ({ ...prev, name: newName }));
      setSessionRefreshKey((k: number) => k + 1);
    }
    return r;
  };

  const handleContinueSession = useCallback(async (id: string) => {
    const r = await updateSession(id, { isEnded: false });
    if (r.success) {
      setSessionEnded(false);
      setSessionRefreshKey((k: number) => k + 1);
    }
  }, []);

  const handleLoadSession = useCallback(async (sessionId: string) => {
    console.log("[handleLoadSession] firing for:", sessionId);
    const result = await loadSession(sessionId);
    if (result.success && result.session) {
      const { session } = result;
      setCurrentSession({
        sessionId: session.id,
        startDate: new Date(session.createdAt).toISOString(),
        name: session.name || undefined,
      });
      setDbSessionId(sessionId);
      setSessionEnded(!!(session as any).isEnded);
      setRoundHistory([]);
      setRoundState({ active: false, format: PICK_PARTNER_FORMAT, matches: [], submitted: false });
      if (session.config) {
        const savedName = (session.config as any).eventName ?? "";
        updateConfig("eventName", String(savedName));
      }
      // Reset first: stale pool/standings from a previously loaded session
      // must not survive into this one (empty-session bug 2026-10-07)
      setEventPool([]);
      setStandings([]);
      const rawPlayerIds = session.playerIds as unknown as string[];
      const playerIdArray = Array.isArray(rawPlayerIds) ? rawPlayerIds : rawPlayerIds ? JSON.parse(rawPlayerIds as string) : [];
      if (playerIdArray.length > 0) {
        const playersResult = await getPlayersByIds(playerIdArray);
        if (playersResult.success && playersResult.players) {
          const loadedPlayers = playersResult.players;
          setEventPool(loadedPlayers);
          // replay the ledger into the queue rows so the pick engine
          // remembers the games/sits from before the refresh
          setCourtQueue((q) => restoreFromRounds(q, (session.rounds as unknown as CompletedRound[]) ?? [], (loadedPlayers as any[]).map((p: any) => ({ id: p.id, dupr: p.duprScore ?? p.manualDuprScore ?? 3.0 }))));
          const freshEntries = buildEntriesFromPlayers(loadedPlayers);
          setStandings(initializeSeeds(freshEntries, config.orderGap));
          if (session.rounds) {
            const loadedRounds = session.rounds as unknown as CompletedRound[];
            const computed = initializeSeeds(calculateStandingsFromRounds(freshEntries, loadedRounds, loadedPlayers, config), config.orderGap);
            setStandings(computed);
            loadedRounds.forEach(round => addRoundToHistory(round));
          }
        }
      } else if (session.rounds) {
        // Rounds-only session: derive pool + standings from ONE source so
        // they cannot diverge (the + button keys off pool state)
        const loadedRounds = session.rounds as unknown as CompletedRound[];
        loadedRounds.forEach(round => addRoundToHistory(round));
        const derivedIds = [...new Set(loadedRounds.flatMap(r => r.matches.flatMap(m => [...m.team1, ...m.team2, ...(m.byePlayerId ? [m.byePlayerId] : [])])))];
        const derivedPool = derivedIds.map(id => ({ id, name: id, isSitting: false })) as unknown as Player[];
        setCourtQueue((q) => restoreFromRounds(q, loadedRounds, derivedIds.map((id) => ({ id, dupr: 3.0 }))));
        const computed = initializeSeeds(calculateStandingsFromRounds([], loadedRounds, derivedPool, config), config.orderGap);
        setStandings(computed);
        // the sit flags ride the last round's sittingOut - without them a
        // refresh queued the seated players back onto the courts (Frank 2026-11-25)
        const sittingIds = new Set<string>((loadedRounds[loadedRounds.length - 1]?.sittingOut ?? []) as string[]);
        setEventPool(computed.map(e => ({ id: e.id, name: e.name, duprId: e.duprId, duprScore: e.duprScore, isSitting: sittingIds.has(e.id) })) as unknown as Player[]);
      }
    }
  }, [config, updateConfig, addRoundToHistory, setStandings, setEventPool, setCurrentSession, setDbSessionId, setRoundHistory, setRoundState]);

  // Initial load
    useEffect(() => {
    loadPlayersFromDatabase(session?.user?.id);
    }, [session?.user?.id, loadPlayersFromDatabase]);


    useEffect(() => {
    // Wipe ONLY on a real logout transition — not on mount (session is
    // briefly undefined while auth loads; that used to clear the hydrated
    // pool on every refresh)
    if (authStatus === "authenticated") {
        wasAuthed.current = true;
        return;
    }
    if (authStatus === "unauthenticated" && wasAuthed.current) {
        wasAuthed.current = false;
        resetPlayers();
    }
    }, [authStatus, resetPlayers]);

  // ============================================================
  // RENDER
  // ============================================================

  // No full-app loading gate (2026-12-04): hiding the whole app behind
  // `if (loading)` made the mount swap the page height = the CLS 1.0 that
  // failed Lighthouse. The chrome renders at once and the panels fill in
  // (every panel has its own empty state). The loading flag still drives
  // usePlayerDatabase's fetch.

  
// <p className="text-sm">Tournament Management & Round Robin Scheduling</p>

  return (
    <div
      className="min-h-screen p-4 md:p-8"
      // THE HOLD (Frank's pick C, 2026-12-08): the app area holds its shape
      // and fades in ONCE the data lands - one calm reveal instead of the
      // panels visibly settling. The markup stays in the HTML (opacity, not
      // display) so search + screen readers keep the content.
      style={{ opacity: loading ? 0 : 1, transition: "opacity 240ms ease" }}
    >
      <header className="mb-6 px-2 max-w-6xl mx-auto">
        <div className="relative flex items-center justify-center mb-4">
          <div className="text-2xl md:text-3xl font-bold">{"🏓"} Pickleball</div>
          {/* pinned left — the feedback envelope (Frank 2026-11-26) */}
          <div className="absolute left-0 top-1/2 -translate-y-1/2">
            <FeedbackForm context={`event: ${config.eventName || "(unnamed)"} · mode: ${config.format === "COURT" ? "by Court" : "by Round"} · pickleball.gqz.app`} />
          </div>
          {/* pinned right — the toggle never moves with the title (Frank) */}
          <div className="absolute right-0 top-1/2 -translate-y-1/2"><ThemeToggle /></div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1">
          <a
            href="https://gqz.app"
            onClick={(e) => { if (!confirm("Are you sure you want to leave this page?")) e.preventDefault(); }}
            className="text-lg px-2 py-1 rounded-md hover:opacity-80 transition-opacity"
            aria-label="Home"
          >
            🏠
          </a>
          {/* the FAQ lives behind a ? type button next to home (Frank 2026-12-08) */}
          <a
            href="/faq"
            className="text-lg px-2 py-1 rounded-md hover:opacity-80 transition-opacity font-bold"
            aria-label="FAQ"
          >
            ?
          </a>
          </div>
          <AuthHeader session={session} />
        </div>
      </header>

      <div className="max-w-6xl mx-auto space-y-6">
        <SettingsPanel config={config} updateConfig={updateConfig} onRestartEvent={handleRestartEvent} sessionId={dbSessionId} sessionName={currentSession.name} onRenameSession={handleRenameSession} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <PlayerDatabase
            players={allPlayers}
            userId={session?.user?.id}  // ← Add this
            eventPool={eventPool}
            onAddPlayer={(formData) => addNewPlayer(formData, session?.user?.id)}
            onDeletePlayer={(id) => deleteExistingPlayer(id, userId)}
            onRemoveFromClubRoster={(playerId) => removeClubPlayer(session!.user.id, playerId)}  // <-- Add this
            onFetchDupr={fetchDuprForPlayer}
            onUpdatePlayer={updateExistingPlayer}
            onAddToPool={(player) => addToPoolWithStandings(player, userId)}
            onRemoveFromPool={removeFromPoolWithStandings}
            onRefreshPlayers={() => loadPlayersFromDatabase(session?.user?.id)}  // ← Add this
          />
          <EventPool
            eventPool={eventPool}
            onToggleSitting={toggleSittingPaired}
            onRemoveFromPool={removeFromPoolPaired}
            onClearAll={handleClearPool}
            teamsMode={config.format === "COURT" || config.roundFormat === "TEAMS"}
            pairMap={config.pairMap || {}}
            onPair={handlePair}
          />
        </div>

        {config.format === "COURT" ? (
          <CourtRolling
            sessionEnded={sessionEnded}
            queue={courtQueue}
            names={names}
            cfg={courtCfg}
            pairMap={config.pairMap || {}}
            venueCap={config.courts || 6}
            strip={pairingStrip}
            onClaim={handleCourtClaim}
            onUndoClaim={(court) => setCourtQueue((q) => unclaimCourt(q, court))}
            onSubmit={handleCourtSubmit}
            onPairingsSeen={handlePairingsSeen} swapSel={swapSel} onSwapClick={handleSwapClick} onRefresh={() => setTimerTick((x) => x + 1)} />
        ) : (
        <CourtsPanel
          roundState={roundState}
          eventPool={eventPool}
          standings={standings}
          currentRoundNumber={currentRoundNumber}
          defaultRoundFormat={config.roundFormat || "FIXED_14V23"}
          onStartPickPartner={() => startStandardRound(PICK_PARTNER_FORMAT)}
          onStartFixed14v23={() => startStandardRound(resolveRoundFormat())}
          onRegenerateByes={() => regenerateByes(config.byeTopProtection, config.byeBonusTop)}
          onUpdateMatchScore={matchGenActions.updateMatchScore}
          onSwapPlayers={matchGenActions.swapPlayers}
          onSubmitRound={submitRoundResults}
          sessionEnded={sessionEnded}
          onContinueSession={() => dbSessionId && handleContinueSession(dbSessionId)}
          onCancelRound={matchGenActions.cancelRound}
          onVetoBye={vetoPlayerBye}
          onStartNextRound={startNextRound}
          submitted={roundState.submitted} />
        )}

        {config.format === "COURT" && (
          <WaitingPanel queue={courtQueue} cfg={courtCfg} names={names} swapSel={swapSel} onSwapClick={handleSwapClick} />
        )}

        <StandingsTable
          mode={config.format === "COURT" ? "court" : "round"}
          courtScore={courtScore}
            pairMap={config.pairMap || {}}
          standings={computedStandings}
          onRegenerateByes={() => regenerateByes(config.byeTopProtection, config.byeBonusTop)}
        />

        {config.format === "COURT" ? (
          <>
          <GameLog
            roundHistory={roundHistory}
            names={names}
            sessionEnded={sessionEnded}
            onEndSession={async () => {
              // always mark ended locally (the button used to do NOTHING
              // without a DB session - Frank 2026-12-08); persist when one
              // exists (the by-court flow creates it on the first submit)
              if (dbSessionId) await endSession(dbSessionId);
              setSessionEnded(true);
            }} onEditRound={handleEditRound} onDeleteRound={handleDeleteRound}
            userId={session?.user?.id}
            currentDbSessionId={dbSessionId}
            sessionRefreshKey={sessionRefreshKey}
            onLoadSession={handleLoadSession}
            onContinueSession={handleContinueSession}
            onDeleteSession={async (id) => {
              await deleteSession(id);
              setCurrentSession({ sessionId: Date.now().toString(), startDate: new Date().toISOString() });
              setDbSessionId(undefined);
              setRoundHistory([]);
              setRoundState({ active: false, format: PICK_PARTNER_FORMAT, matches: [], submitted: false });
              setEventPool([]);
              setStandings([]);
              setSessionRefreshKey((k: number) => k + 1);
            }} />
          </>
        ) : (
        <RoundHistoryPanel
          roundHistory={roundHistory}
          currentSessionId={currentSession.sessionId}
          eventPool={eventPool}
          config={config}
          onEditRound={handleEditRound}
          onDeleteRound={handleDeleteRound}
          userId={session?.user?.id}           // ← ADD
          sessionRefreshKey={sessionRefreshKey}
          currentDbSessionId={dbSessionId}    // ← ADD
          onLoadSession={handleLoadSession}
          onEndSession={async (id) => {
            // End = DB flag only; keep the session loaded so standings/rounds stay viewable
            await endSession(id);
            setSessionEnded(true);
          }}
          onContinueSession={handleContinueSession}
          onDeleteSession={async (id) => {
            await deleteSession(id);
            setCurrentSession({ sessionId: Date.now().toString(), startDate: new Date().toISOString() });
            setDbSessionId(undefined);
            setRoundHistory([]);
            setRoundState({ active: false, format: PICK_PARTNER_FORMAT, matches: [], submitted: false });
            setEventPool([]);
            setStandings([]);
          }}
          />
        )}      </div>
    </div>
  );
}


