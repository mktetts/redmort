/**
 * Daily streaks: consecutive UTC days on which a player restored the daily Relic.
 *
 * A Streak Shield (bought with XP) covers one missed day: when the player next restores a daily
 * Relic, shields are spent on the days missed in between and the streak carries on.
 */

export type Streak = {
  /** Days in a row, as of `lastDay`. */
  current: number;
  /** Longest streak ever. */
  best: number;
  /** UTC day (YYYY-MM-DD) of the last restored daily Relic, or '' if never. */
  lastDay: string;
  /** Shields held, each covering one missed day. */
  shields: number;
};

export const emptyStreak = (): Streak => ({ current: 0, best: 0, lastDay: '', shields: 0 });

export const SHIELD_PRICE = 60;
export const SHIELDS_MAX = 3;

/** Bonus XP (to the wallet) for restoring the daily Relic on day `streak` of a streak: +5 a day, up to +50. */
export const streakBonus = (streak: number) => Math.min(Math.max(streak, 0), 10) * 5;

const DAY_MS = 86_400_000;
/** Whole days from UTC day `a` to UTC day `b` (both YYYY-MM-DD). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** The streak after restoring the daily Relic on `today`. Same-day repeats change nothing. */
export function advanceStreak(s: Streak, today: string): { next: Streak; shieldsUsed: number } {
  if (s.lastDay === today) return { next: s, shieldsUsed: 0 };
  const gap = s.lastDay ? daysBetween(s.lastDay, today) : Infinity;
  const missed = gap - 1;
  let current = 1;
  let shieldsUsed = 0;
  if (gap === 1) current = s.current + 1;
  else if (Number.isFinite(missed) && missed > 0 && missed <= s.shields) {
    shieldsUsed = missed;
    current = s.current + 1;
  }
  const next = { current, best: Math.max(s.best, current), lastDay: today, shields: s.shields - shieldsUsed };
  return { next, shieldsUsed };
}

export type StreakStatus =
  /** Restored today. */
  | 'done'
  /** Restored yesterday: restore today to keep it. */
  | 'at-risk'
  /** Days were missed, but shields will cover them if the player restores today. */
  | 'shielded'
  /** No streak running. */
  | 'none';

/** How the streak stands on `today`, and its length as shown to the player. */
export function streakStatus(s: Streak, today: string): { status: StreakStatus; days: number } {
  if (!s.lastDay || s.current === 0) return { status: 'none', days: 0 };
  const gap = daysBetween(s.lastDay, today);
  if (gap <= 0) return { status: 'done', days: s.current };
  if (gap === 1) return { status: 'at-risk', days: s.current };
  if (gap - 1 <= s.shields) return { status: 'shielded', days: s.current };
  return { status: 'none', days: 0 };
}
