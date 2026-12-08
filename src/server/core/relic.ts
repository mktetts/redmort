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
import type { HuntReward } from '../../shared/api';
import { credit, spend } from './wallet';
import { flairOptIn, setFlairOptIn } from './streak';

/*
 * Redis layout (per subreddit installation):
 *   redmort:daily:<YYYY-MM-DD>          JSON RelicDef — today's emoji Relic, created on first request
 *   redmort:hx:<id>                     JSON RelicDef — a player's forged Relic (with its drawing)
 *   redmort:hx:index                    sorted set, member = id, score = createdAt (newest last)
 *   redmort:hx:by:<user>                sorted set, member = id, score = createdAt — Relics <user> hid
 *   redmort:run:<user>:<id>             JSON HuntProgress
 *   redmort:solvers:<id>                sorted set, member = username, score = completedAt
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
  await redis.del(runKey(user, h.id));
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
  if (h.kind !== 'player') return { progress: next };

  const wager = (await activeWager(user, h)) ?? 0;
  await redis.del(attemptKey(user, h.id));
  await redis.set(claimKey(h.id), user, { nx: true });
  const won = (await redis.get(claimKey(h.id))) === user && !h.bountyClaimedBy;
  const bounty = won ? (h.bounty ?? 0) : 0;
  await credit(user, wager + bounty);
  return { progress: next, reward: { bounty, wagerBack: wager, from: h.creator ?? '' } };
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

/**
 * Testing aid: forget today's hunt for `user` — their daily progress and the Relic they hid today (if any),
 * so the whole daily → hide flow can be played again. Returns a short description of what was removed.
 */
export async function resetMyDay(user: string, now = Date.now()): Promise<string> {
  const day = utcDay(now);
  const daily = await getDaily(now);
  const removed: string[] = [];

  for (const id of await hiddenToday(user, now)) {
    const h = await getRelic(id);
    removed.push(h ? `hidden Relic "${h.title}" (sealed ${new Date(h.createdAt).toISOString().slice(11, 16)} UTC)` : `a stale record (${id})`);
    if (h && !h.bountyClaimedBy) await credit(user, (h.bounty ?? 0) + (h.guards ?? 0) * GUARD_PRICE);
    await redis.del(hxKey(id), solversKey(id), claimKey(id));
    await redis.zRem(INDEX, [id]);
    await redis.zRem(byKey(user), [id]);
  }
  // Records from the old one-per-day lock, if any survive.
  const legacy = `redmort:hx:forged:${user}:${day}`;
  const legacyId = await redis.get(legacy);
  if (legacyId) {
    removed.push(`an old hidden-Relic lock (${legacyId})`);
    await redis.del(legacy);
  }

  const progress = await loadProgress(user, daily);
  if (progress.found.length) removed.push(`today's ${progress.found.length}/${pieceCount(daily)} shards`);
  await redis.del(runKey(user, daily.id));
  await redis.zRem(solversKey(daily.id), [user]);

  return removed.length ? `Reset u/${user}: removed ${removed.join(' and ')}.` : `Nothing to reset for u/${user} today.`;
}

/** Remember every player who has opened the game, so a full wipe can find all their keys. */
export async function registerUser(user: string, now = Date.now()): Promise<void> {
  await redis.zAdd(USERS, { member: user, score: now });
}

/**
 * Testing aid: delete ALL RedMort game data — every profile, wallet, Relic, hunt, wager, solver list,
 * daily Relic and the leaderboard. Devvit Redis has no key scan, so the keys are rebuilt from the indexes
 * the game keeps (players, hidden Relics, recent days). Bumps the data epoch so tabs left open can't
 * re-upload old progress. The scheduled-post counter is kept, so post numbers stay unique.
 */
export async function wipeAllData(admin: string, now = Date.now()): Promise<{ players: number; relics: number }> {
  const forged = (await redis.zRange(INDEX, 0, -1, { by: 'rank' })).map((r) => r.member);
  const days: string[] = [];
  for (let d = -2; d <= 120; d++) days.push(utcDay(now - d * 86_400_000));
  const ids = [...forged, ...days.map((day) => `daily-${day}`)];

  const users = new Set<string>([admin]);
  for (const key of [USERS, 'redmort:leaderboard:xp', 'redmort:streaks']) {
    for (const r of await redis.zRange(key, 0, -1, { by: 'rank' })) users.add(r.member);
  }
  for (const id of forged) {
    const raw = await redis.get(hxKey(id));
    const creator = raw ? (JSON.parse(raw) as RelicDef).creator : undefined;
    if (creator) users.add(creator);
  }
  for (const id of ids) for (const r of await redis.zRange(solversKey(id), 0, -1, { by: 'rank' })) users.add(r.member);

  const del = async (keys: string[]) => {
    for (let i = 0; i < keys.length; i += 200) await redis.del(...keys.slice(i, i + 200));
  };
  await del([
    ...forged.map(hxKey),
    ...ids.map(solversKey),
    ...ids.map(claimKey),
    ...days.map(dailyKey),
  ]);
  for (const u of users) {
    if (await flairOptIn(u)) await setFlairOptIn(u, false); // also takes the flair off Reddit
    await del([
      `redmort:profile:${u}`,
      `redmort:streak:${u}`,
      `redmort:wallet:${u}`,
      byKey(u),
      ...ids.map((id) => runKey(u, id)),
      ...ids.map((id) => attemptKey(u, id)),
      ...days.map((day) => `redmort:hx:forged:${u}:${day}`),
    ]);
  }
  await del([INDEX, 'redmort:leaderboard:xp', 'redmort:streaks', USERS]);
  await redis.incrBy(EPOCH, 1);
  return { players: users.size, relics: forged.length };
}

/** Changes on every full wipe; profile saves carrying an older epoch are refused. */
export const EPOCH = 'redmort:epoch';
export async function dataEpoch(): Promise<number> {
  return Number((await redis.get(EPOCH)) ?? 0) || 0;
}
