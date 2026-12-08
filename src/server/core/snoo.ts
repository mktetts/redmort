import { reddit, redis } from '@devvit/web/server';

/*
 * redmort:avatar:<user>   the player's Snoovatar image URL, cached for a week; '' (no Snoovatar) only for an
 *                         hour, so a player who builds one soon sees it. The expiry also keeps us in line with
 *                         Reddit's rules: a deleted account's avatar disappears on its own.
 */
const snooKey = (user: string) => `redmort:avatar:${user}`;
const WEEK = 7 * 24 * 60 * 60;
const HOUR = 60 * 60;

/** Snoovatar URLs for these players (players without one are left out). Never throws. */
export async function snoovatars(
  users: (string | null | undefined)[]
): Promise<Record<string, string>> {
  const unique = [...new Set(users.filter((u): u is string => !!u))];
  const pairs = await Promise.all(
    unique.map(async (user) => {
      try {
        const cached = await redis.get(snooKey(user));
        if (cached !== undefined && cached !== null)
          return [user, cached] as const;
        const url = (await reddit.getSnoovatarUrl(user)) ?? '';
        await redis.set(snooKey(user), url);
        await redis.expire(snooKey(user), url ? WEEK : HOUR);
        return [user, url] as const;
      } catch (e) {
        console.error(`RedMort: no Snoovatar for u/${user}`, e);
        return [user, ''] as const;
      }
    })
  );
  return Object.fromEntries(pairs.filter(([, url]) => url));
}

export const snooCacheKey = snooKey;
