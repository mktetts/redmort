import type { InitResponse, LeaderboardEntry, LeaderboardResponse, SaveProfileResponse } from '../../shared/api';
import { createDefaultProfile as sharedDefault, type PlayerProfile } from '../../shared/profile';
import { initHunts, setStreakBoard } from './hunts';

/**
 * Player progress lives in the subreddit's Devvit Redis, keyed by the viewer's Reddit username.
 * The webview loads it once (`/api/init`, before React renders), then saves changes with a short
 * debounce and flushes when the post is hidden or closed. Logged-out viewers play without saving.
 */

type RedditSession = {
  username: string | null;
  subredditName: string;
  myRank: number | null;
  leaderboard: LeaderboardEntry[];
  saveState: 'idle' | 'saving' | 'saved' | 'error' | 'guest';
  /** Testing: may wipe all game data. */
  admin: boolean;
};

let profile: PlayerProfile = sharedDefault('Wandering Soul');
/** The server's data epoch when this tab loaded; a full wipe changes it. */
let epoch = 0;
let session: RedditSession = { username: null, subredditName: '', myRank: null, leaderboard: [], saveState: 'guest', admin: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const patch = (p: Partial<RedditSession>) => {
  session = { ...session, ...p };
  emit();
};

export const subscribeSession = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getSession = () => session;

/** Load the player's profile and the leaderboard from the server. Call once before rendering. */
export async function hydrateFromServer(): Promise<void> {
  try {
    const res = await fetch('/api/init');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as InitResponse;
    profile = data.profile;
    epoch = data.epoch ?? 0;
    initHunts(data);
    patch({
      username: data.username,
      subredditName: data.subredditName,
      myRank: data.myRank,
      leaderboard: data.leaderboard,
      saveState: data.username ? 'idle' : 'guest',
      admin: !!data.admin,
    });
  } catch (err) {
    console.error('RedMort: could not load progress, playing offline', err);
    patch({ saveState: 'error' });
  }
}

export function createDefaultProfile(): PlayerProfile {
  return sharedDefault(session.username ?? 'Wandering Soul');
}

export function loadProfile(): PlayerProfile {
  return profile;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;

async function push(keepalive = false): Promise<void> {
  if (!session.username || !dirty) return;
  dirty = false;
  patch({ saveState: 'saving' });
  try {
    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, epoch }),
      keepalive,
    });
    // All data was reset since this tab loaded: don't resurrect old progress, start fresh.
    if (res.status === 409) {
      window.location.reload();
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as SaveProfileResponse;
    patch({ saveState: 'saved', myRank: data.myRank });
  } catch (err) {
    console.error('RedMort: save failed', err);
    dirty = true;
    patch({ saveState: 'error' });
  }
}

/** Save any pending progress now (before the server checks the XP balance for a purchase). */
export async function flushProfile(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  await push();
}

/** Remember the latest profile and save it to Reddit shortly after changes settle. */
export function saveProfile(next: PlayerProfile): void {
  if (next === profile && !dirty) return; // initial render: nothing changed
  profile = next;
  if (!session.username) return;
  dirty = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void push(), 800);
}

/** Erase this player's progress on the server. */
export async function clearProfile(): Promise<void> {
  if (timer) clearTimeout(timer);
  dirty = false;
  profile = createDefaultProfile();
  if (!session.username) return;
  try {
    await fetch('/api/profile/reset', { method: 'POST' });
    patch({ myRank: null, saveState: 'saved' });
    await refreshLeaderboard();
  } catch (err) {
    console.error('RedMort: reset failed', err);
  }
}

/** Testing (admins only): delete ALL game data on the server, then reload from scratch. */
export async function wipeAllData(): Promise<{ ok: boolean; message: string }> {
  if (timer) clearTimeout(timer);
  dirty = false;
  try {
    const res = await fetch('/api/admin/wipe', { method: 'POST' });
    const data = (await res.json().catch(() => ({}))) as { message?: string; players?: number; relics?: number };
    if (!res.ok) return { ok: false, message: data.message ?? `HTTP ${res.status}` };
    return { ok: true, message: `Wiped ${data.players ?? 0} players and ${data.relics ?? 0} hidden Relics.` };
  } catch {
    return { ok: false, message: 'The castle could not be reached.' };
  }
}

export async function refreshLeaderboard(): Promise<void> {
  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) return;
    const data = (await res.json()) as LeaderboardResponse;
    patch({ leaderboard: data.entries, myRank: data.myRank });
    if (data.streakBoard) setStreakBoard(data.streakBoard);
  } catch {
    // keep the last board
  }
}

// Flush pending progress if the player leaves or backgrounds the post.
if (typeof window !== 'undefined') {
  const flush = () => {
    if (dirty) void push(true);
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}
