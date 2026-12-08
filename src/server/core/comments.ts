import { reddit, redis } from '@devvit/web/server';
import type { RelicDef } from '../../shared/relic';
import { utcDay } from '../../shared/relic';
import { streakStatus } from '../../shared/streak';
import { getStreak } from './streak';

type T1 = `t1_${string}`;
type T3 = `t3_${string}`;

/*
 * Sharing a run as a Reddit comment, following Reddit's rules for game-score comments:
 *  - each game post gets one pinned prompt comment from the app;
 *  - a player shares only by pressing a button, and the comment is posted from their own account;
 *  - a score-only comment is a reply to the pinned prompt; with the player's own words it may be top-level.
 *
 * redmort:prompt:<postId>          id of the post's pinned prompt comment
 * redmort:shared:<postId>:<relic>:<user>   set once the player shared that run on that post
 */
const promptKey = (postId: string) => `redmort:prompt:${postId}`;
const sharedKey = (postId: string, relicId: string, user: string) => `redmort:shared:${postId}:${relicId}:${user}`;

export const PROMPT_TEXT =
  '⚔ **Hunters, share your run here.** Press *Share my run* after you restore the Relic to post your time and streak ' +
  'as a reply. No spoilers about where the shards hide!';

/** Post and pin the prompt comment on a game post (once). Cosmetic: failures are logged, not thrown. */
export async function ensurePrompt(postId: string): Promise<string | null> {
  const existing = await redis.get(promptKey(postId));
  if (existing) return existing;
  try {
    const comment = await reddit.submitComment({ id: postId as T3, text: PROMPT_TEXT, runAs: 'APP' });
    await comment.distinguish(true).catch((e: unknown) => console.error('RedMort: could not pin the prompt', e));
    await redis.set(promptKey(postId), comment.id);
    return comment.id;
  } catch (e) {
    console.error('RedMort: could not post the prompt comment', e);
    return null;
  }
}

export type ShareInput = { timeMs: number; hero: string; message: string };

const clean = (s: unknown, max: number) =>
  typeof s === 'string' ? s.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '';

function duration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The comment body: what was restored, how fast, with which hero, the streak, and the player's own words. */
export async function shareText(user: string, h: RelicDef, input: ShareInput, now = Date.now()): Promise<string> {
  const what =
    h.kind === 'daily'
      ? `Restored today's Relic ${h.emoji ?? ''}`.trim()
      : `Restored “${clean(h.title, 60)}”, hidden by u/${h.creator ?? 'unknown'}`;
  const parts = [`☠ **${what}**`];
  if (Number.isFinite(input.timeMs) && input.timeMs > 0 && input.timeMs < 24 * 3600_000) parts.push(`in ${duration(input.timeMs)}`);
  const hero = clean(input.hero, 30).replace(/[^\p{L}\p{N} '-]/gu, '');
  if (hero) parts.push(`as the ${hero}`);
  const { status, days } = streakStatus(await getStreak(user), utcDay(now));
  const streak = status === 'done' && days >= 2 ? ` · 🔥 ${days}-day streak` : '';
  const message = clean(input.message, 500);
  return `${parts.join(' ')}${streak}${message ? `\n\n${message}` : ''}`;
}

export class AlreadyShared extends Error {}
export class NoPrompt extends Error {}

/**
 * Post the player's run as a comment from their account. Score-only: a reply to the pinned prompt;
 * with their own message: a top-level comment. Returns the new comment's permalink.
 */
export async function shareRun(
  user: string,
  postId: string,
  h: RelicDef,
  input: ShareInput,
): Promise<{ permalink: string; reply: boolean }> {
  const key = sharedKey(postId, h.id, user);
  if (await redis.get(key)) throw new AlreadyShared('You already shared this run here');
  const text = await shareText(user, h, input);
  const hasMessage = !!clean(input.message, 500);
  // Score-only comments may only ever go under the pinned prompt, never top-level.
  const parent = hasMessage ? postId : await ensurePrompt(postId);
  if (!parent) throw new NoPrompt("The share thread isn't ready. Add a few words of your own, or try again.");
  const comment = await reddit.submitComment({ id: parent as T1 | T3, text, runAs: 'USER' });
  await redis.set(key, comment.id);
  return { permalink: comment.permalink, reply: parent !== postId };
}
