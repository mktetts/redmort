/**
 * Player profile, shared by the webview (client) and the Devvit server.
 * The server stores one profile per Reddit username in Redis; the username is the player id.
 */

export type VesselKind = 'bookshelf' | 'chest' | 'crate' | 'statue' | 'trap';
const VESSEL_KINDS: readonly VesselKind[] = ['bookshelf', 'chest', 'crate', 'statue', 'trap'];

export type CollectedRelic = {
  seed: number;
  /** Object that held the last piece (older saves: the vessel). */
  vesselKind: VesselKind;
  collectedAt: number;
  timeMs: number;
  relicId?: string;
  /** The restored emoji (daily), or the title of a player's drawing. */
  emoji?: string;
  title?: string;
  creator?: string;
};

export type PlayerProfile = {
  version: 1;
  /** Reddit username (without the u/ prefix). */
  username: string;
  avatar: number;
  totalXp: number;
  dungeonsCompleted: number;
  dungeonsStarted: number;
  cluesFound: number;
  spellsCast: number;
  puzzlesSolved: number;
  bestTimeMs: number | null;
  collection: CollectedRelic[];
  createdAt: number;
};

export const HERO_COUNT = 4;
export const MAX_COLLECTION = 200;

export function createDefaultProfile(username: string, now = Date.now()): PlayerProfile {
  return {
    version: 1,
    username,
    avatar: 0,
    totalXp: 0,
    dungeonsCompleted: 0,
    dungeonsStarted: 0,
    cluesFound: 0,
    spellsCast: 0,
    puzzlesSolved: 0,
    bestTimeMs: null,
    collection: [],
    createdAt: now,
  };
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

function sanitizeRelic(v: unknown): CollectedRelic | null {
  if (!v || typeof v !== 'object') return null;
  const h = v as Record<string, unknown>;
  const kind = VESSEL_KINDS.find((k) => k === h.vesselKind);
  if (!kind) return null;
  const str = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : undefined);
  const out: CollectedRelic = { seed: count(h.seed), vesselKind: kind, collectedAt: count(h.collectedAt), timeMs: count(h.timeMs) };
  const relicId = str(h.relicId, 80), emoji = str(h.emoji, 16), title = str(h.title, 40), creator = str(h.creator, 40);
  if (relicId) out.relicId = relicId;
  if (emoji) out.emoji = emoji;
  if (title) out.title = title;
  if (creator) out.creator = creator;
  return out;
}

/**
 * Repair any value into a valid profile for `username`. Unknown fields are dropped, numbers are
 * clamped to non-negative integers, and the username always comes from the caller (never the payload).
 */
export function sanitizeProfile(raw: unknown, username: string, now = Date.now()): PlayerProfile {
  const base = createDefaultProfile(username, now);
  if (!raw || typeof raw !== 'object') return base;
  const p = raw as Record<string, unknown>;
  const collection = Array.isArray(p.collection)
    ? p.collection.map(sanitizeRelic).filter((h): h is CollectedRelic => h !== null).slice(-MAX_COLLECTION)
    : [];
  const best = p.bestTimeMs;
  return {
    version: 1,
    username,
    avatar: count(p.avatar) % HERO_COUNT,
    totalXp: count(p.totalXp),
    dungeonsCompleted: count(p.dungeonsCompleted),
    dungeonsStarted: count(p.dungeonsStarted),
    cluesFound: count(p.cluesFound),
    spellsCast: count(p.spellsCast),
    puzzlesSolved: count(p.puzzlesSolved),
    bestTimeMs: typeof best === 'number' && Number.isFinite(best) && best > 0 ? Math.floor(best) : null,
    collection,
    createdAt: count(p.createdAt) || base.createdAt,
  };
}

/** Most XP one save may add. A perfect clear earns roughly 600 XP; this leaves room for batched saves. */
export const MAX_XP_GAIN_PER_SAVE = 3000;

/**
 * Merge an incoming save onto the stored profile so progress can only move forward:
 * counters never decrease, XP grows by at most MAX_XP_GAIN_PER_SAVE, the collection only grows.
 * (Resetting progress is a separate, explicit endpoint.)
 */
export function mergeProgress(stored: PlayerProfile, incoming: PlayerProfile): PlayerProfile {
  const up = (a: number, b: number) => Math.max(a, b);
  const knownSeeds = new Set(stored.collection.map((h) => `${h.seed}:${h.collectedAt}`));
  const added = incoming.collection.filter((h) => !knownSeeds.has(`${h.seed}:${h.collectedAt}`));
  const bests = [stored.bestTimeMs, incoming.bestTimeMs].filter((t): t is number => t !== null);
  return {
    ...stored,
    avatar: incoming.avatar,
    totalXp: Math.min(up(stored.totalXp, incoming.totalXp), stored.totalXp + MAX_XP_GAIN_PER_SAVE),
    dungeonsCompleted: up(stored.dungeonsCompleted, incoming.dungeonsCompleted),
    dungeonsStarted: up(stored.dungeonsStarted, incoming.dungeonsStarted),
    cluesFound: up(stored.cluesFound, incoming.cluesFound),
    spellsCast: up(stored.spellsCast, incoming.spellsCast),
    puzzlesSolved: up(stored.puzzlesSolved, incoming.puzzlesSolved),
    bestTimeMs: bests.length ? Math.min(...bests) : null,
    collection: [...stored.collection, ...added].slice(-MAX_COLLECTION),
  };
}
