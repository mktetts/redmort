import { useSyncExternalStore } from "react";
import type {
  AttemptResponse,
  CommunityResponse,
  FailResponse,
  ForgeResponse,
  RelicResponse,
  HuntResponse,
  HuntReward,
  InitResponse,
  ShopRequest,
  WalletResponse,
  FlairResponse,
  StreakEntry,
  StreakGain,
  ShareResponse,
  StartResponse,
  TimeEntry,
  LeaderboardResponse,
} from "../../shared/api";
import { emptyStreak, type Streak } from "../../shared/streak";
import { emptyWallet, type Wallet } from "../../shared/economy";
import { flushProfile } from "./profileStorage";
import {
  DAILY_EMOJIS,
  emptyProgress,
  PIECE_COLS,
  PIECE_ROWS,
  pieceCount,
  utcDay,
  type CommunityEntry,
  type RelicDef,
  type HuntProgress,
} from "../../shared/relic";

/**
 * Relic hunts: today's daily Relic, the viewer's progress on every hunt they've touched, and other
 * players' forged Relics. Found pieces are saved to the server one by one, so a hunt resumes where it
 * was left. Logged-out viewers hunt with progress kept only in this page.
 */
type HuntState = {
  daily: RelicDef;
  /** Progress by Relic id. */
  progress: Record<string, HuntProgress>;
  /** Relics the viewer hid today, oldest first. */
  hiddenToday: string[];
  loggedIn: boolean;
  /** XP spent and received, and the owned wand — kept by the server. */
  wallet: Wallet;
  /** The bounty / returned wager from the last player's Relic restored. */
  lastReward: (HuntReward & { relicId: string }) | null;
  community: { unlocked: boolean; entries: CommunityEntry[]; loading: boolean; loaded: boolean };
  /** The viewer's daily streak (kept by the server). */
  streak: Streak;
  /** Set when the last hunt restored today's daily Relic: the streak bonus to celebrate. */
  lastStreakGain: StreakGain | null;
  /** Whether the viewer wears their rank as subreddit flair. */
  flair: boolean;
  /** Longest streaks in this subreddit. */
  streakBoard: StreakEntry[];
  /** Today's daily Relic: the fastest solve times, and the viewer's own. */
  todayBoard: TimeEntry[];
  myTodayMs: number | null;
  /** Snoovatar image URLs by username, gathered from every server reply that names players. */
  snoo: Record<string, string>;
};

/** Used only when the server can't be reached: same emoji and castle for everyone on that day. */
function offlineDaily(now = Date.now()): RelicDef {
  const day = utcDay(now);
  const hash = [...day].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return {
    id: `daily-${day}`,
    kind: "daily",
    title: `The Relic of ${day}`,
    emoji: DAILY_EMOJIS[hash % DAILY_EMOJIS.length],
    seed: (hash % 900_000_000) + 1000,
    rows: PIECE_ROWS,
    cols: PIECE_COLS,
    day,
    createdAt: now,
  };
}

let state: HuntState = {
  daily: offlineDaily(),
  progress: {},
  hiddenToday: [],
  wallet: emptyWallet(),
  lastReward: null,
  loggedIn: false,
  community: { unlocked: false, entries: [], loading: false, loaded: false },
  streak: emptyStreak(),
  lastStreakGain: null,
  flair: false,
  streakBoard: [],
  todayBoard: [],
  myTodayMs: null,
  snoo: {},
};
const listeners = new Set<() => void>();
const set = (fn: (s: HuntState) => HuntState) => {
  state = fn(state);
  listeners.forEach(l => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useHunts = () => useSyncExternalStore(subscribe, () => state);
export const getHunts = () => state;
export const progressOf = (h: RelicDef) => state.progress[h.id] ?? emptyProgress(h.id);
export const dailyRestored = () => !!progressOf(state.daily).completedAt;

/** Called by hydrateFromServer with the /api/init payload. */
export function initHunts(data: InitResponse) {
  set(s => ({
    ...s,
    daily: data.daily,
    progress: { ...s.progress, [data.daily.id]: data.dailyProgress },
    hiddenToday: data.hiddenToday ?? [],
    wallet: data.wallet ?? emptyWallet(),
    loggedIn: !!data.username,
    streak: data.streak ?? emptyStreak(),
    flair: !!data.flair,
    streakBoard: data.streakBoard ?? [],
    todayBoard: data.todayBoard ?? [],
    myTodayMs: data.myTodayMs ?? null,
    snoo: { ...s.snoo, ...data.snoo },
  }));
}

/** Full Relic (with its drawing) plus saved progress, before hunting it. */
export async function loadHunt(h: RelicDef): Promise<RelicDef> {
  if (h.kind === "daily") return h;
  const res = await fetch(`/api/relic/${encodeURIComponent(h.id)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as RelicResponse;
  set(s => ({ ...s, progress: { ...s.progress, [h.id]: data.progress } }));
  return data.relic;
}

/** Record a found piece: instantly in the page, then on the server. */
export async function reportPiece(h: RelicDef, index: number): Promise<HuntProgress> {
  const before = progressOf(h);
  const found = [...new Set([...before.found, index])].sort((a, b) => a - b);
  const local: HuntProgress = { relicId: h.id, found, completedAt: found.length === pieceCount(h) ? Date.now() : null };
  set(s => ({ ...s, progress: { ...s.progress, [h.id]: local } }));
  if (!state.loggedIn) return local;
  try {
    const res = await fetch(`/api/relic/${encodeURIComponent(h.id)}/piece`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { progress, wallet, reward, streakGain } = (await res.json()) as HuntResponse;
    if (wallet) set(s => ({ ...s, wallet }));
    if (streakGain) set(s => ({ ...s, streak: streakGain.streak, lastStreakGain: streakGain }));
    if (reward) set(s => ({ ...s, lastReward: { ...reward, relicId: h.id } }));
    // Keep whichever knows more pieces (a slow response must not undo a newer local find).
    set(s => {
      const cur = s.progress[h.id];
      const merged = cur && cur.found.length > progress.found.length ? cur : progress;
      return { ...s, progress: { ...s.progress, [h.id]: merged } };
    });
    return progress;
  } catch (err) {
    console.error("RedMort: could not save the piece", err);
    return local;
  }
}

const fullCache = new Map<string, Promise<RelicDef>>();
/** A Relic with its drawing, for showing (not hunting) it. Cached per id. */
export function fetchRelic(id: string): Promise<RelicDef> {
  let p = fullCache.get(id);
  if (!p) {
    p = fetch(`/api/relic/${encodeURIComponent(id)}`).then(async res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return ((await res.json()) as RelicResponse).relic;
    });
    p.catch(() => fullCache.delete(id));
    fullCache.set(id, p);
  }
  return p;
}

export async function refreshCommunity(): Promise<void> {
  set(s => ({ ...s, community: { ...s.community, loading: true } }));
  try {
    const res = await fetch("/api/community");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CommunityResponse;
    set(s => ({
      ...s,
      progress: Object.fromEntries([...Object.entries(s.progress), ...data.entries.map(e => [e.relic.id, e.progress] as const)]),
      community: { unlocked: data.unlocked, entries: data.entries, loading: false, loaded: true },
      snoo: { ...s.snoo, ...data.snoo },
    }));
  } catch (err) {
    console.error("RedMort: could not load other hunters' Relics", err);
    set(s => ({ ...s, community: { ...s.community, loading: false, loaded: true } }));
  }
}

export type ForgeResult = { ok: true; relic: RelicDef } | { ok: false; message: string };

async function post<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) return { ok: false, message: data.message || `The castle refused (HTTP ${res.status}).` };
    return { ok: true, data };
  } catch {
    return { ok: false, message: "The castle could not be reached. Try again." };
  }
}

/** Buy a wand or a recharge. Pending XP is saved first so the server sees it. */
export async function buy(item: ShopRequest): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!state.loggedIn) return { ok: false, message: "Log in to Reddit to use the shop." };
  await flushProfile();
  const r = await post<WalletResponse>("/api/shop", item);
  if (!r.ok) return r;
  set(s => ({ ...s, wallet: r.data.wallet, ...(r.data.streak ? { streak: r.data.streak } : {}) }));
  return { ok: true };
}

/** Wear (or stop wearing) your rank as subreddit flair. Returns the flair text when it's on. */
export async function setFlair(on: boolean): Promise<{ ok: true; text: string | null } | { ok: false; message: string }> {
  if (!state.loggedIn) return { ok: false, message: "Log in to Reddit to wear flair." };
  await flushProfile();
  const r = await post<FlairResponse>("/api/flair", { on });
  if (!r.ok) return r;
  set(s => ({ ...s, flair: r.data.on }));
  return { ok: true, text: r.data.text };
}

/** The streak and today's-fastest boards from a fresh /api/leaderboard. */
export function setBoards(data: LeaderboardResponse) {
  set(s => ({
    ...s,
    streakBoard: data.streakBoard ?? s.streakBoard,
    todayBoard: data.todayBoard ?? s.todayBoard,
    myTodayMs: data.myTodayMs ?? s.myTodayMs,
    snoo: { ...s.snoo, ...data.snoo },
  }));
}

/** The castle is on screen: the server starts this hunter's clock (it keeps the first start if they resume). */
export function markStarted(h: RelicDef): void {
  if (!state.loggedIn || progressOf(h).completedAt) return;
  void post<StartResponse>(`/api/relic/${encodeURIComponent(h.id)}/start`, {});
}

/** Enter a player's Relic: the server holds the wager (its bounty) until the hunt ends. */
export async function enterHunt(h: RelicDef): Promise<{ ok: true; wager: number } | { ok: false; message: string }> {
  if (h.kind !== "player") return { ok: true, wager: 0 };
  await flushProfile();
  const r = await post<AttemptResponse>(`/api/relic/${encodeURIComponent(h.id)}/attempt`, {});
  if (!r.ok) return r;
  set(s => ({ ...s, wallet: r.data.wallet }));
  return { ok: true, wager: r.data.wager };
}

/** The hunter fell: progress is lost, and a wager goes to the hider. */
export async function reportDeath(h: RelicDef): Promise<{ lostWager: number; to: string | null }> {
  set(s => ({ ...s, progress: { ...s.progress, [h.id]: emptyProgress(h.id) } }));
  if (!state.loggedIn) return { lostWager: 0, to: null };
  const r = await post<FailResponse>(`/api/relic/${encodeURIComponent(h.id)}/fail`, {});
  if (!r.ok) return { lostWager: 0, to: null };
  set(s => ({ ...s, wallet: r.data.wallet }));
  return { lostWager: r.data.lostWager, to: r.data.to };
}

export async function forgeRelic(title: string, image: string, bounty: number, guards: number): Promise<ForgeResult> {
  await flushProfile();
  try {
    const res = await fetch("/api/forge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, image, bounty, guards }),
    });
    const data = (await res.json()) as ForgeResponse | { message?: string };
    if (!res.ok || !("relic" in data)) return { ok: false, message: ("message" in data && data.message) || "The forge went cold." };
    set(s => ({ ...s, hiddenToday: [...s.hiddenToday, data.relic.id], wallet: data.wallet }));
    void refreshCommunity();
    return { ok: true, relic: data.relic };
  } catch {
    return { ok: false, message: "The forge could not be reached. Try again." };
  }
}

/** Post the finished run as a comment from the player's own account (only ever on their request). */
export async function shareRunComment(
  relicId: string,
  timeMs: number,
  hero: string,
  message: string,
): Promise<{ ok: true; permalink: string; reply: boolean } | { ok: false; message: string }> {
  if (!state.loggedIn) return { ok: false, message: "Log in to Reddit to comment." };
  const r = await post<ShareResponse>("/api/share", { relicId, timeMs, hero, message });
  return r.ok ? { ok: true, permalink: r.data.permalink, reply: r.data.reply } : r;
}
