import { useSyncExternalStore } from "react";
import { getSession, subscribeSession } from "../services/profileStorage";

/** The viewer's Reddit identity, rank and the subreddit leaderboard (kept in sync by profileStorage). */
export function useRedditSession() {
  return useSyncExternalStore(subscribeSession, getSession, getSession);
}

/** "u/name" for Reddit users, the plain guest name otherwise. */
export function displayName(name: string, loggedIn: boolean): string {
  return loggedIn ? `u/${name}` : name;
}
