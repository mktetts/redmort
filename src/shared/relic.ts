/**
 * Relics: the picture a player must reassemble from pieces hidden around a dungeon.
 * The daily one is an emoji picked by the server each UTC day; players who finish it can forge their own
 * by drawing a picture, which others can then hunt.
 */

export type RelicKind = 'daily' | 'player';

export type RelicDef = {
  id: string;
  kind: RelicKind;
  title: string;
  /** Daily Relics are an emoji… */
  emoji?: string;
  /** …player Relics are a drawing (PNG data URL). Omitted in listings. */
  image?: string;
  /** Reddit username of the player who forged it. */
  creator?: string;
  /** Dungeon seed: everyone hunting this Relic explores the same castle. */
  seed: number;
  /** The picture is cut into rows x cols jigsaw pieces. */
  rows: number;
  cols: number;
  /** UTC day (YYYY-MM-DD) for daily Relics. */
  day?: string;
  createdAt: number;
  /** Player Relics: XP the hider staked. The first hunter to restore it wins it (and must wager as much to enter). */
  bounty?: number;
  /** Player Relics: monsters bought to guard its pieces. */
  guards?: number;
  /** Who claimed the bounty, once someone has. Later hunters play without a wager. */
  bountyClaimedBy?: string;
};

export type HuntProgress = {
  relicId: string;
  /** Indices of the pieces found so far. */
  found: number[];
  completedAt: number | null;
};

export type CommunityEntry = {
  relic: RelicDef;
  /** The viewer's progress on it. */
  progress: HuntProgress;
  /** How many hunters have restored it. */
  solvers: number;
  mine: boolean;
};

export const PIECE_ROWS = 2;
export const PIECE_COLS = 3;
export const pieceCount = (h: Pick<RelicDef, 'rows' | 'cols'>) => h.rows * h.cols;

/** Side of the square picture, in px. Drawings are made at this size too. */
export const PICTURE_SIZE = 240;
/** Largest drawing the server accepts (PNG data URL length). */
export const MAX_DRAWING_CHARS = 200_000;
export const MAX_TITLE_CHARS = 40;
/** One Relic per player per day, and only after restoring that day's daily Relic. */
export const MAX_HIDES_PER_DAY = 1;

/** The daily pool. Spooky first, but anything recognisable once whole works. */
export const DAILY_EMOJIS = [
  '🎃', '👻', '💀', '🦇', '🕷️', '🐍', '🔮', '🧙', '🗝️', '👑', '🍄', '🌙', '⚡', '🔥', '🐉', '🦉', '🕯️', '⚰️',
  '🧪', '🍎', '💎', '🐸', '🌹', '🦄', '🐙', '🧛', '🧟', '🎩', '🌵', '🐺', '🦂', '🪄', '📜', '🏰', '🐈‍⬛', '🌕',
  '🍷', '🗡️', '🛡️', '🧿', '🪦', '🦴', '🐦‍⬛', '🌋', '🍀', '🦋', '🐢', '🐝',
] as const;

/** UTC day key, e.g. 2026-12-08. */
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export const emptyProgress = (relicId: string): HuntProgress => ({ relicId, found: [], completedAt: null });

/** Repair stored/incoming progress: unique, in-range piece indices; completion only with every piece. */
export function sanitizeProgress(raw: unknown, h: RelicDef): HuntProgress {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = pieceCount(h);
  const found = Array.isArray(p.found)
    ? [...new Set(p.found.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < n))].sort((a, b) => a - b)
    : [];
  const done = typeof p.completedAt === 'number' && p.completedAt > 0 && found.length === n;
  return { relicId: h.id, found, completedAt: done ? Math.floor(p.completedAt as number) : null };
}

export function isValidDrawing(image: unknown): image is string {
  return (
    typeof image === 'string' && image.startsWith('data:image/png;base64,') && image.length <= MAX_DRAWING_CHARS
  );
}

export function cleanTitle(title: unknown): string {
  const t = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_CHARS) : '';
  return t || 'Nameless Relic';
}
