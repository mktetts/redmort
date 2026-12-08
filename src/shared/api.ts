import type { Wallet } from './economy';
import type { CommunityEntry, RelicDef, HuntProgress } from './relic';
import type { PlayerProfile } from './profile';
import type { Streak } from './streak';

export type LeaderboardEntry = {
  rank: number;
  username: string;
  totalXp: number;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  subredditName: string;
  /** null when the viewer is logged out: they can play, but nothing is saved. */
  username: string | null;
  profile: PlayerProfile;
  leaderboard: LeaderboardEntry[];
  /** The viewer's 1-based rank, or null if unranked / logged out. */
  myRank: number | null;
  /** Today's Relic and the viewer's progress on it. */
  daily: RelicDef;
  dailyProgress: HuntProgress;
  /** Bumped by a full data wipe; saves from an older epoch are refused (the tab reloads). */
  epoch: number;
  /** Ids of the Relics the viewer hid today, oldest first. */
  hiddenToday: string[];
  wallet: Wallet;
  /** The viewer's daily streak. */
  streak: Streak;
  /** Whether the viewer wears their rank as subreddit flair. */
  flair: boolean;
  /** Longest streaks in this subreddit. */
  streakBoard: StreakEntry[];
  /** Today's daily Relic: the fastest solve times, and the viewer's own (null if they haven't one). */
  todayBoard: TimeEntry[];
  myTodayMs: number | null;
  /** Snoovatar image URLs by username, for the players named above (the viewer included). */
  snoo: Record<string, string>;
};

export type StreakEntry = { rank: number; username: string; best: number };
/** A solve time, from first entering the castle to the last shard (measured by the server). */
export type TimeEntry = { rank: number; username: string; timeMs: number };
/** The hunter entered a Relic's castle: the server starts their clock. */
export type StartResponse = { type: 'started' };
/** Restoring today's daily Relic: the streak after it, the bonus XP paid, and shields spent on missed days. */
export type StreakGain = { streak: Streak; bonus: number; shieldsUsed: number };
export type FlairRequest = { on: boolean };
export type FlairResponse = { type: 'flair'; on: boolean; text: string | null };

export type SaveProfileRequest = { profile: PlayerProfile; epoch?: number };
export type SaveProfileResponse = { type: 'saved'; profile: PlayerProfile; myRank: number | null };

export type LeaderboardResponse = {
  type: 'leaderboard';
  entries: LeaderboardEntry[];
  myRank: number | null;
  streakBoard: StreakEntry[];
  todayBoard: TimeEntry[];
  myTodayMs: number | null;
  snoo: Record<string, string>;
};

export type ErrorResponse = { status: 'error'; message: string };

/** A piece was found while hunting `relicId`. */
export type PieceFoundRequest = { index: number };
/** `reward` is set when this piece completed a player's Relic. */
export type HuntResponse = {
  type: 'hunt';
  progress: HuntProgress;
  wallet?: Wallet;
  reward?: HuntReward;
  /** Set when this piece restored today's daily Relic. */
  streakGain?: StreakGain;
};
export type HuntReward = { bounty: number; wagerBack: number; from: string };

/** Entering a player's Relic: the wager held until the hunt ends (0 once its bounty is claimed). */
export type AttemptResponse = { type: 'attempt'; wager: number; wallet: Wallet };
/** The hunter fell. Their progress is gone; for a player's Relic the wager went to the hider. */
export type FailResponse = { type: 'failed'; lostWager: number; to: string | null; wallet: Wallet };

export type ShopRequest = { item: 'wand'; tier: number } | { item: 'recharge' } | { item: 'shield' };
export type WalletResponse = { type: 'wallet'; wallet: Wallet; streak?: Streak };

export type RelicResponse = { type: 'relic'; relic: RelicDef; progress: HuntProgress };

/** Other players' Relics. `unlocked` is false until the viewer has restored today's daily Relic. */
export type CommunityResponse = { type: 'community'; unlocked: boolean; entries: CommunityEntry[]; snoo: Record<string, string> };

export type ForgeRequest = { title: string; image: string; bounty: number; guards: number };
export type ForgeResponse = { type: 'forged'; relic: RelicDef; wallet: Wallet };

/** Share a finished run as a comment from the player's account. `message` is optional: blank = a reply under the pinned prompt. */
export type ShareRequest = { relicId: string; timeMs: number; hero: string; message?: string };
export type ShareResponse = { type: 'shared'; permalink: string; reply: boolean };
