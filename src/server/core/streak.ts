import { context, reddit, redis } from '@devvit/web/server';
import { utcDay } from '../../shared/relic';
import {
  advanceStreak,
  emptyStreak,
  SHIELD_PRICE,
  SHIELDS_MAX,
  streakBonus,
  streakStatus,
  type Streak,
} from '../../shared/streak';
import type { StreakEntry, StreakGain } from '../../shared/api';
import { levelInfo } from '../../shared/levels';
import { credit, spend } from './wallet';
import { loadProfile } from './store';

/*
 * redmort:streak:<user>   hash { current, best, lastDay, shields }
 * redmort:streaks         sorted set, member = username, score = best streak (the streak leaderboard)
 * redmort:flair:<user>    '1' when the player chose to wear their rank as subreddit flair
 */
const streakKey = (user: string) => `redmort:streak:${user}`;
export const STREAK_BOARD = 'redmort:streaks';
const flairKey = (user: string) => `redmort:flair:${user}`;

export async function getStreak(user: string): Promise<Streak> {
  const h = await redis.hGetAll(streakKey(user));
  if (!h || !Object.keys(h).length) return emptyStreak();
  const n = (v: string | undefined) => Math.max(0, Number.parseInt(v ?? '0', 10) || 0);
  return { current: n(h.current), best: n(h.best), lastDay: h.lastDay ?? '', shields: n(h.shields) };
}

async function putStreak(user: string, s: Streak): Promise<void> {
  await redis.hSet(streakKey(user), {
    current: String(s.current),
    best: String(s.best),
    lastDay: s.lastDay,
    shields: String(s.shields),
  });
  if (s.best > 0) await redis.zAdd(STREAK_BOARD, { member: user, score: s.best });
}

/** The daily Relic was restored: extend the streak, pay its bonus, refresh the player's flair. */
export async function onDailyRestored(user: string, now = Date.now()): Promise<StreakGain> {
  const before = await getStreak(user);
  const today = utcDay(now);
  if (before.lastDay === today) return { streak: before, bonus: 0, shieldsUsed: 0 };
  const { next, shieldsUsed } = advanceStreak(before, today);
  await putStreak(user, next);
  const bonus = streakBonus(next.current);
  await credit(user, bonus);
  await syncFlair(user);
  return { streak: next, bonus, shieldsUsed };
}

export class TooManyShields extends Error {}

export async function buyShield(user: string): Promise<Streak> {
  const s = await getStreak(user);
  if (s.shields >= SHIELDS_MAX) throw new TooManyShields(`You can hold at most ${SHIELDS_MAX} shields`);
  await spend(user, SHIELD_PRICE);
  const next = { ...s, shields: s.shields + 1 };
  await putStreak(user, next);
  return next;
}

export async function topStreaks(limit = 10): Promise<StreakEntry[]> {
  const rows = await redis.zRange(STREAK_BOARD, 0, limit - 1, { by: 'rank', reverse: true });
  return rows.map((r, i) => ({ rank: i + 1, username: r.member, best: r.score }));
}

export async function deleteStreak(user: string): Promise<void> {
  await Promise.all([redis.del(streakKey(user), flairKey(user)), redis.zRem(STREAK_BOARD, [user])]);
}

/* ── Flair ── */

export const flairOptIn = async (user: string) => (await redis.get(flairKey(user))) === '1';

/** The flair text: rank title, level and a running streak, e.g. "☠ Relic Hunter · Lv 7 · 🔥12". */
export async function flairText(user: string, now = Date.now()): Promise<string> {
  const [profile, streak] = await Promise.all([loadProfile(user), getStreak(user)]);
  const lvl = levelInfo(profile.totalXp);
  const { days } = streakStatus(streak, utcDay(now));
  return `☠ ${lvl.title} · Lv ${lvl.level}${days >= 2 ? ` · 🔥${days}` : ''}`.slice(0, 64);
}

/** Put the player's current rank on their flair (only if they opted in). Failures never break the game. */
export async function syncFlair(user: string): Promise<void> {
  const subredditName = context.subredditName;
  if (!subredditName || !(await flairOptIn(user))) return;
  try {
    await reddit.setUserFlair({
      subredditName,
      username: user,
      text: await flairText(user),
      backgroundColor: '#5a0d0d',
      textColor: 'light',
    });
  } catch (e) {
    console.error('RedMort: could not set flair', e);
  }
}

/** Turn rank flair on or off. Returns whether it's now on. */
export async function setFlairOptIn(user: string, on: boolean): Promise<boolean> {
  if (on) {
    await redis.set(flairKey(user), '1');
    await syncFlair(user);
    return true;
  }
  await redis.del(flairKey(user));
  const subredditName = context.subredditName;
  if (subredditName) {
    try {
      await reddit.removeUserFlair(subredditName, user);
    } catch (e) {
      console.error('RedMort: could not remove flair', e);
    }
  }
  return false;
}
