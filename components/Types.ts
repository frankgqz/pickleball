// Shared types for Pickleball Tournament Manager
// ============================================================
// MATCH FORMATS (Discriminated Unions)
// ============================================================
export type MatchFormat =
  | { type: "PICK_PARTNER"; allowPartnerRepeat?: boolean }
  | { type: "FIXED_14V23"; partnerLock?: boolean }
  | { type: "POOL_PLAY"; poolsCount: number }
  | { type: "SOCIAL" }
  | { type: "TEAMS" }
  | { type: "KING_OF_HILL" }
  | { type: "SEMIS" }
  | { type: "FINALS" };

// Convenience constants for format creation
export const PICK_PARTNER_FORMAT: MatchFormat = { type: "PICK_PARTNER", allowPartnerRepeat: false };
export const FIXED_14V23_FORMAT: MatchFormat = { type: "FIXED_14V23", partnerLock: true };
export const POOL_PLAY_FORMAT = (poolsCount: number): MatchFormat => ({ type: "POOL_PLAY", poolsCount });
export const SOCIAL_FORMAT: MatchFormat = { type: "SOCIAL" };
export const TEAMS_FORMAT: MatchFormat = { type: "TEAMS" };
export const KING_OF_HILL_FORMAT: MatchFormat = { type: "KING_OF_HILL" };
export const SEMIS_FORMAT: MatchFormat = { type: "SEMIS" };
export const FINALS_FORMAT: MatchFormat = { type: "FINALS" };

// Helper to check format type
export function isPickPartnerFormat(fmt: MatchFormat): boolean {
  return fmt.type === "PICK_PARTNER";
}
export function isFixed14v23Format(fmt: MatchFormat): boolean {
  return fmt.type === "FIXED_14V23";
}
export function isPoolPlayFormat(fmt: MatchFormat): boolean {
  return fmt.type === "POOL_PLAY";
}
export function isKingOfHillFormat(fmt: MatchFormat): boolean {
  return fmt.type === "KING_OF_HILL";
}
export function isFinalsFormat(fmt: MatchFormat): boolean {
  return fmt.type === "FINALS" || fmt.type === "SEMIS";
}

// ============================================================
// PLAYER
// ============================================================
export interface Player {
  id: string;
  name: string;
  duprId?: string | null;
  duprNumericId?: string | null;
  duprScore?: number | null;       // Only from DUPR API (3 decimals)
  manualDuprScore?: number | null; // Manually entered (1 decimal)
  imageUrl?: string | null;
  isSitting?: boolean;
  lastRefreshed?: Date | null;
}

// ============================================================
// STANDINGS
// ============================================================
export interface StandingsEntry {
  id: string;
  name: string;
  duprId?: string | null;
  duprScore?: number | null;
  // Seed fields
  seed: number;
  seedAdjustment: number;
  // Order history per round
  orderHistory: { round: number; change: number; reason: string }[];
  // Bye calculations
  byeBase: number;
  byeMod: number;
  byeCount: number;
  sitOutCount: number;
  // Results
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  // Computed fields (optional)
  winPct?: number | null;
  ptsPct?: number | null;
}

// ============================================================
// TOURNAMENT CONFIG
// ============================================================
export interface TournamentConfig {
  // by-Court scoring weights (Frank formula, 2026-11-03)
  courtGames: number
  courtWaitMin: number
  courtDuprClose: number
  courtMinPlayed: number
  courtDuprScore: number
  courtDupLast: number
  courtSitRatio: number
  courtJoinBonus: number
  format: "STANDARD"  | "COURT" | "FIXED_PARTNER" | "POOL_PLAY";
  roundFormat?: "FIXED_14V23" | "PICK_PARTNER" | "SOCIAL" | "TEAMS";
  /** Teams mode: playerId -> partnerId (MUTUAL). Latest pairing only. */
  pairMap?: Record<string, string>;
  eventName?: string;
  // CSV export settings
  matchType: "D" | "S";                        // "D" = doubles, "S" = singles
  scoreType: "SIDEOUT" | "RALLY";
  bestOf: 1 | 3 | 5;
  // Match engine settings
  orderGap: number;
  band: number;
  winLossMagnitude: number;
  courtBonus: number;
  byeTopProtection: number;
  byeBonusTop: number;
  sitProtection: number;
  lateJoinBonus: number;
  courts: number;
  teamsPerPool: number;
  finalsFormat: "top2" | "top4" | "all";
  poolFinals?: {
    poolsCount: number;
    finalistsPerPool: number;
    groupStageWinsFor: number;
    finalsWinsFor: number;
  };
}

// ============================================================
// MATCH
// ============================================================
export interface Match {
  id: string;
  court: number;
  team1: string[];   // player IDs
  team2: string[];   // player IDs
  team1Score?: number;
  team2Score?: number;
  durationMin?: number; // by-court: the game's length (the timer's minutes)
  bye?: boolean;
  byePlayerId?: string;
}

// ============================================================
// COMPLETED ROUND
// ============================================================
export interface CompletedRound {
  roundNumber: number;
  date: string;
  format: MatchFormat;
  matches: Match[];
  sittingOut: string[];
  sessionId: string;
}

// ============================================================
// GAME SESSION (in-memory, current session)
// ============================================================
export interface GameSession {
  sessionId: string;
  name?: string;
  startDate: string;
  endDate?: string;
}

// ============================================================
// ROUND STATE (in-memory, active round)
// ============================================================
export interface RoundState {
  active: boolean;
  format: MatchFormat;
  matches: Match[];
  submitted: boolean;
  stage?: "pool" | "quarters" | "semis" | "finals";
  poolId?: string;
}

// ============================================================
// SESSION (from DB)
// ============================================================
export interface Session {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  isEnded: boolean;
  config: TournamentConfig;
  playerIds: string[];
  rounds?: SessionRound[];
}

// ============================================================
// SESSION ROUND (from DB)
// ============================================================
export interface SessionRound {
  id: string;
  sessionId: string;
  roundNumber: number;
  date: string;
  format: MatchFormat;
  matches: Match[];
  sittingOut: string[];
}

// ============================================================
// PLAYER PERSPECTIVE (future)
// ============================================================
export interface PlayerProfile {
  id: string;
  name: string;
  email?: string;
  duprNumericId?: string;
  duprId?: string;
}