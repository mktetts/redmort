import { describe, expect, test } from 'vitest';
import { createDefaultProfile, MAX_XP_GAIN_PER_SAVE, mergeProgress, sanitizeProfile } from './profile';

describe('sanitizeProfile', () => {
  test('always uses the Reddit username from the server, never the payload', () => {
    const p = sanitizeProfile({ username: 'someone_else', totalXp: 50 }, 'real_user');
    expect(p.username).toBe('real_user');
    expect(p.totalXp).toBe(50);
  });

  test('repairs garbage into a valid profile', () => {
    const p = sanitizeProfile({ totalXp: -5, avatar: 99, collection: [{ vesselKind: 'nuke' }, 'x'], bestTimeMs: 'fast' }, 'u');
    expect(p.totalXp).toBe(0);
    expect(p.avatar).toBeLessThan(4);
    expect(p.collection).toEqual([]);
    expect(p.bestTimeMs).toBeNull();
    expect(sanitizeProfile(null, 'u')).toMatchObject({ username: 'u', totalXp: 0 });
  });
});

describe('mergeProgress', () => {
  const stored = { ...createDefaultProfile('u', 1), totalXp: 1000, dungeonsCompleted: 3, bestTimeMs: 90_000 };

  test('progress only moves forward', () => {
    const incoming = { ...stored, totalXp: 10, dungeonsCompleted: 1, bestTimeMs: 120_000 };
    const m = mergeProgress(stored, incoming);
    expect(m.totalXp).toBe(1000);
    expect(m.dungeonsCompleted).toBe(3);
    expect(m.bestTimeMs).toBe(90_000);
  });

  test('caps how much XP a single save can add', () => {
    const m = mergeProgress(stored, { ...stored, totalXp: 999_999 });
    expect(m.totalXp).toBe(1000 + MAX_XP_GAIN_PER_SAVE);
  });

  test('keeps the avatar choice and appends new Relics once', () => {
    const h = { seed: 7, vesselKind: 'chest' as const, collectedAt: 5, timeMs: 60_000 };
    const once = mergeProgress(stored, { ...stored, avatar: 2, collection: [h] });
    const twice = mergeProgress(once, { ...once, collection: [h] });
    expect(once.avatar).toBe(2);
    expect(twice.collection).toHaveLength(1);
  });
});
