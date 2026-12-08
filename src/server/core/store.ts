import { redis } from '@devvit/web/server';
import type { LeaderboardEntry } from '../../shared/api';
import { createDefaultProfile, sanitizeProfile, type PlayerProfile } from '../../shared/profile';

/*
 * Redis layout (Devvit Redis is scoped to one app installation, i.e. one subreddit):
 *   redmort:profile:<username>   JSON PlayerProfile
 *   redmort:leaderboard:xp       sorted set, member = username, score = totalXp
 */
const profileKey = (username: string) => `redmort:profile:${username}`;
const LEADERBOARD = 'redmort:leaderboard:xp';

export async function loadProfile(username: string): Promise<PlayerProfile> {
  const raw = await redis.get(profileKey(username));
  if (!raw) return createDefaultProfile(username);
  try {
    return sanitizeProfile(JSON.parse(raw), username);
  } catch {
    return createDefaultProfile(username);
  }
}

export async function storeProfile(profile: PlayerProfile): Promise<void> {
  await redis.set(profileKey(profile.username), JSON.stringify(profile));
  await syncRank(profile.username, profile);
}

/** Rank hunters by the XP they hold (earned + won − spent), so wagers and bounties move the ranks. */
export async function syncRank(username: string, profile?: PlayerProfile): Promise<void> {
  const p = profile ?? (await loadProfile(username));
  const w = await redis.hGetAll(`redmort:wallet:${username}`);
  const n = (v: string | undefined) => (v ? Number.parseInt(v, 10) || 0 : 0);
  const score = Math.max(0, p.totalXp + n(w?.received) - n(w?.spent));
  if (score > 0) await redis.zAdd(LEADERBOARD, { member: username, score });
  else await redis.zRem(LEADERBOARD, [username]);
}

export async function deleteProfile(username: string): Promise<void> {
  await redis.del(profileKey(username));
  await redis.zRem(LEADERBOARD, [username]);
}

export async function topPlayers(limit = 10): Promise<LeaderboardEntry[]> {
  const rows = await redis.zRange(LEADERBOARD, 0, limit - 1, { by: 'rank', reverse: true });
  return rows.map((r, i) => ({ rank: i + 1, username: r.member, totalXp: r.score }));
}

/** 1-based rank with the highest XP first, or null when the player is not on the board. */
export async function rankOf(username: string): Promise<number | null> {
  const [ascending, total] = await Promise.all([redis.zRank(LEADERBOARD, username), redis.zCard(LEADERBOARD)]);
  return ascending === undefined ? null : total - ascending;
}
