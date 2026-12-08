import { redis } from '@devvit/web/server';
import {
  cleanTitle,
  DAILY_EMOJIS,
  emptyProgress,
  PIECE_COLS,
  PIECE_ROWS,
  pieceCount,
  sanitizeProgress,
  utcDay,
  type CommunityEntry,
  type RelicDef,
  type HuntProgress,
} from '../../shared/relic';
import { BOUNTY_MAX, BOUNTY_MIN, GUARD_PRICE, GUARDS_MAX } from '../../shared/economy';
import type { HuntReward, TimeEntry } from '../../shared/api';
import { credit, spend } from './wallet';

/*
 * Redis layout (per subreddit installation):
 *   redmort:daily:<YYYY-MM-DD>          JSON RelicDef — today's emoji Relic, created on first request
 *   redmort:hx:<id>                     JSON RelicDef — a player's forged Relic (with its drawing)
 *   redmort:hx:index                    sorted set, member = id, score = createdAt (newest last)
 *   redmort:hx:by:<user>                sorted set, member = id, score = createdAt — Relics <user> hid
 *   redmort:run:<user>:<id>             JSON HuntProgress
 *   redmort:solvers:<id>                sorted set, member = username, score = completedAt
 *   redmort:start:<user>:<id>           when <user> first entered <id>'s castle on this run (ms; set once, 3-day expiry)
 *   redmort:times:<id>                  sorted set, member = username, score = solve time in ms (start → last shard)
 *   redmort:hx:claim:<id>               who claimed a player Relic's bounty (first to restore it; set once)
 *   redmort:attempt:<user>:<id>         the XP <user> wagered to hunt player Relic <id>, held until they win or fall
 */
export const USERS = 'redmort:users';
const dailyKey = (day: string) => `redmort:daily:${day}`;
const hxKey = (id: string) => `redmort:hx:${id}`;
const INDEX = 'redmort:hx:index';
const byKey = (user: string) => `redmort:hx:by:${user}`;
const runKey = (user: string, id: string) => `redmort:run:${user}:${id}`;
const solversKey = (id: string) => `redmort:solvers:${id}`;
const startKey = (user: string, id: string) => `redmort:start:${user}:${id}`;
const timesKey = (id: string) => `redmort:times:${id}`;
const START_TTL = 3 * 24 * 60 * 60;
const claimKey = (id: string) => `redmort:hx:claim:${id}`;
const attemptKey = (user: string, id: string) => `redmort:attempt:${user}:${id}`;

const randomSeed = () => Math.floor(Math.random() * 900_000_000) + 1000;

/** Today's Relic. The first request of the day picks the emoji; `setNX` keeps concurrent requests in agreement. */
export async function getDaily(now = Date.now()): Promise<RelicDef> {
  const day = utcDay(now);
  const existing = await redis.get(dailyKey(day));
  if (existing) return JSON.parse(existing) as RelicDef;
  const emoji = DAILY_EMOJIS[Math.floor(Math.random() * DAILY_EMOJIS.length)]!;
  const def: RelicDef = {
    id: `daily-${day}`,
    kind: 'daily',
    title: `The Relic of ${day}`,
    emoji,
    seed: randomSeed(),
    rows: PIECE_ROWS,
    cols: PIECE_COLS,
    day,
    createdAt: now,
  };
  await redis.set(dailyKey(day), JSON.stringify(def), { nx: true });
  // Re-read: if another request won the race, everyone gets its pick.
  const stored = await redis.get(dailyKey(day));
  return stored ? (JSON.parse(stored) as RelicDef) : def;
}

export async function getRelic(id: string): Promise<RelicDef | null> {
  if (id.startsWith('daily-')) {
    const raw = await redis.get(dailyKey(id.slice('daily-'.length)));
    return raw ? (JSON.parse(raw) as RelicDef) : null;
  }
  const raw = await redis.get(hxKey(id));
  if (!raw) return null;
  const h = JSON.parse(raw) as RelicDef;
  const claimedBy = await redis.get(claimKey(id));
  return claimedBy ? { ...h, bountyClaimedBy: claimedBy } : h;
}

/** XP a hunter must wager to enter: the bounty, until someone has claimed it. */
export const wagerFor = (h: RelicDef) => (h.kind === 'player' && !h.bountyClaimedBy ? (h.bounty ?? 0) : 0);

export async function activeWager(user: string, h: RelicDef): Promise<number | null> {
  const v = await redis.get(attemptKey(user, h.id));
  return v === undefined || v === null ? null : Number(v) || 0;
}

/** Enter a player's Relic hunt, holding the wager. Re-entering an unfinished hunt costs nothing more. */
export async function startAttempt(user: string, h: RelicDef): Promise<number> {
  const held = await activeWager(user, h);
  if (held !== null) return held;
  const wager = wagerFor(h);
  if (wager > 0) await spend(user, wager);
  await redis.set(attemptKey(user, h.id), String(wager));
  return wager;
}

/** The hunter fell: their progress is lost, and for a player's Relic their wager goes to the hider. */
export async function failHunt(user: string, h: RelicDef): Promise<{ lostWager: number; to: string | null }> {
  await redis.del(runKey(user, h.id), startKey(user, h.id));
  const wager = (await activeWager(user, h)) ?? 0;
  await redis.del(attemptKey(user, h.id));
  if (h.kind === 'player' && h.creator && wager > 0) {
    await credit(h.creator, wager);
    return { lostWager: wager, to: h.creator };
  }
  return { lostWager: 0, to: null };
}

export async function loadProgress(user: string, h: RelicDef): Promise<HuntProgress> {
  const raw = await redis.get(runKey(user, h.id));
  if (!raw) return emptyProgress(h.id);
  try {
    return sanitizeProgress(JSON.parse(raw), h);
  } catch {
    return emptyProgress(h.id);
  }
}

/**
 * Record one found piece. Progress only grows; the last piece completes the hunt and counts the solver.
 * Completing a player's Relic settles the wager: the first to restore it claims the bounty too.
 */
export async function recordPiece(
  user: string,
  h: RelicDef,
  index: number,
  now = Date.now(),
): Promise<{ progress: HuntProgress; reward?: HuntReward }> {
  const progress = await loadProgress(user, h);
  if (!Number.isInteger(index) || index < 0 || index >= pieceCount(h) || progress.completedAt) return { progress };
  const found = [...new Set([...progress.found, index])].sort((a, b) => a - b);
  const next: HuntProgress = { relicId: h.id, found, completedAt: found.length === pieceCount(h) ? now : null };
  await redis.set(runKey(user, h.id), JSON.stringify(next));
  if (!next.completedAt) return { progress: next };
  await redis.zAdd(solversKey(h.id), { member: user, score: now });
  // The server's own clock times the run, so a hunter can't report a faster time than they took.
  const started = Number(await redis.get(startKey(user, h.id)));
  if (started > 0 && started <= now) await redis.zAdd(timesKey(h.id), { member: user, score: now - started });
  await redis.del(startKey(user, h.id));
  if (h.kind !== 'player') return { progress: next };

  const wager = (await activeWager(user, h)) ?? 0;
  await redis.del(attemptKey(user, h.id));
  await redis.set(claimKey(h.id), user, { nx: true });
  const won = (await redis.get(claimKey(h.id))) === user && !h.bountyClaimedBy;
  const bounty = won ? (h.bounty ?? 0) : 0;
  await credit(user, wager + bounty);
  return { progress: next, reward: { bounty, wagerBack: wager, from: h.creator ?? '' } };
}

/** The hunter entered the castle: start their clock, unless this run already started (resuming keeps the first time). */
export async function markStarted(user: string, h: RelicDef, now = Date.now()): Promise<void> {
  if ((await loadProgress(user, h)).completedAt) return;
  await redis.set(startKey(user, h.id), String(now), { nx: true });
  await redis.expire(startKey(user, h.id), START_TTL);
}

/** The fastest solve times for a Relic (today's daily on the ranks), quickest first, and the viewer's own. */
export async function fastestSolvers(
  id: string,
  viewer: string | null,
  limit = 10,
): Promise<{ board: TimeEntry[]; mine: number | null }> {
  const [rows, mine] = await Promise.all([
    redis.zRange(timesKey(id), 0, limit - 1, { by: 'rank' }),
    viewer ? redis.zScore(timesKey(id), viewer) : Promise.resolve(undefined),
  ]);
  return {
    board: rows.map((r, i) => ({ rank: i + 1, username: r.member, timeMs: r.score })),
    mine: mine ?? null,
  };
}

export async function hasRestoredDaily(user: string, now = Date.now()): Promise<boolean> {
  const daily = await getDaily(now);
  return !!(await loadProgress(user, daily)).completedAt;
}

/** Ids of the Relics `user` hid during today's UTC day, oldest first. */
export async function hiddenToday(user: string, now = Date.now()): Promise<string[]> {
  const start = Date.parse(`${utcDay(now)}T00:00:00Z`);
  const rows = await redis.zRange(byKey(user), start, start + 86_400_000 - 1, { by: 'score' });
  return rows.map(r => r.member);
}

export class BadStake extends Error {}

/** Hide a drawing as a Relic. The bounty and the guards are paid up front (throws NotEnoughXp). */
export async function forgeRelic(
  user: string,
  title: string,
  image: string,
  bounty: number,
  guards: number,
  now = Date.now(),
): Promise<RelicDef> {
  if (!Number.isInteger(bounty) || bounty < BOUNTY_MIN || bounty > BOUNTY_MAX)
    throw new BadStake(`The bounty must be ${BOUNTY_MIN}–${BOUNTY_MAX} XP`);
  if (!Number.isInteger(guards) || guards < 0 || guards > GUARDS_MAX) throw new BadStake(`Hire 0–${GUARDS_MAX} guards`);
  await spend(user, bounty + guards * GUARD_PRICE);
  const id = `${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const def: RelicDef = {
    id,
    kind: 'player',
    title: cleanTitle(title),
    image,
    creator: user,
    seed: randomSeed(),
    rows: PIECE_ROWS,
    cols: PIECE_COLS,
    createdAt: now,
    bounty,
    guards,
  };
  await redis.set(hxKey(id), JSON.stringify(def));
  await redis.zAdd(INDEX, { member: id, score: now });
  await redis.zAdd(byKey(user), { member: id, score: now });
  return def;
}

/** Newest forged Relics with the viewer's progress (drawings left out to keep the list small). */
export async function listCommunity(viewer: string | null, limit = 30): Promise<CommunityEntry[]> {
  const rows = await redis.zRange(INDEX, 0, limit - 1, { by: 'rank', reverse: true });
  const entries = await Promise.all(
    rows.map(async ({ member: id }) => {
      const h = await getRelic(id);
      if (!h) return null;
      const [progress, solvers] = await Promise.all([
        viewer ? loadProgress(viewer, h) : Promise.resolve(emptyProgress(h.id)),
        redis.zCard(solversKey(h.id)),
      ]);
      const { image: _image, ...listing } = h;
      return { relic: listing, progress, solvers, mine: !!viewer && h.creator === viewer } satisfies CommunityEntry;
    }),
  );
  return entries.filter((e): e is CommunityEntry => e !== null);
}

/** Remember every player who has opened the game (an index of players, since Devvit Redis has no key scan). */
export async function registerUser(user: string, now = Date.now()): Promise<void> {
  await redis.zAdd(USERS, { member: user, score: now });
}

/** Changes on every full wipe; profile saves carrying an older epoch are refused. */
export const EPOCH = 'redmort:epoch';
export async function dataEpoch(): Promise<number> {
  return Number((await redis.get(EPOCH)) ?? 0) || 0;
}
