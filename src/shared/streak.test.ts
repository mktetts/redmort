import { describe, expect, test } from 'vitest';
import { advanceStreak, emptyStreak, streakBonus, streakStatus, type Streak } from './streak';

const s = (over: Partial<Streak>): Streak => ({ ...emptyStreak(), ...over });

describe('advanceStreak', () => {
  test('first restore starts a streak of 1', () => {
    expect(advanceStreak(emptyStreak(), '2026-12-08').next).toEqual({ current: 1, best: 1, lastDay: '2026-12-08', shields: 0 });
  });

  test('the next day extends it, and best follows', () => {
    const { next } = advanceStreak(s({ current: 4, best: 4, lastDay: '2026-12-07' }), '2026-12-08');
    expect(next.current).toBe(5);
    expect(next.best).toBe(5);
  });

  test('a second restore on the same day changes nothing', () => {
    const before = s({ current: 3, best: 6, lastDay: '2026-12-08', shields: 1 });
    expect(advanceStreak(before, '2026-12-08')).toEqual({ next: before, shieldsUsed: 0 });
  });

  test('a missed day without a shield restarts at 1 but keeps the best', () => {
    const { next } = advanceStreak(s({ current: 9, best: 9, lastDay: '2026-12-05' }), '2026-12-08');
    expect(next).toEqual({ current: 1, best: 9, lastDay: '2026-12-08', shields: 0 });
  });

  test('shields cover missed days, one each', () => {
    const { next, shieldsUsed } = advanceStreak(s({ current: 9, best: 9, lastDay: '2026-12-05', shields: 3 }), '2026-12-08');
    expect(shieldsUsed).toBe(2);
    expect(next).toEqual({ current: 10, best: 10, lastDay: '2026-12-08', shields: 1 });
  });

  test('too few shields: none are spent and the streak restarts', () => {
    const { next, shieldsUsed } = advanceStreak(s({ current: 9, best: 9, lastDay: '2026-12-01', shields: 2 }), '2026-12-08');
    expect(shieldsUsed).toBe(0);
    expect(next.current).toBe(1);
    expect(next.shields).toBe(2);
  });

  test('crosses month and year boundaries', () => {
    expect(advanceStreak(s({ current: 2, best: 2, lastDay: '2026-12-31' }), '2027-01-01').next.current).toBe(3);
  });
});

describe('streakStatus', () => {
  test('done today, at risk the day after, gone after a gap', () => {
    const st = s({ current: 4, best: 4, lastDay: '2026-12-08' });
    expect(streakStatus(st, '2026-12-08')).toEqual({ status: 'done', days: 4 });
    expect(streakStatus(st, '2026-12-09')).toEqual({ status: 'at-risk', days: 4 });
    expect(streakStatus(st, '2026-12-10')).toEqual({ status: 'none', days: 0 });
  });

  test('shielded while shields still cover the gap', () => {
    const st = s({ current: 4, best: 4, lastDay: '2026-12-08', shields: 1 });
    expect(streakStatus(st, '2026-12-10')).toEqual({ status: 'shielded', days: 4 });
    expect(streakStatus(st, '2026-12-11').status).toBe('none');
  });
});

test('streak bonus grows 5 XP a day up to 50', () => {
  expect([1, 2, 10, 30].map(streakBonus)).toEqual([5, 10, 50, 50]);
});
