import type { RunState } from "../../types/game";

export const XP_REWARDS = {
  piece: 40,
  puzzle: 10,
  relic: 150,
  completionBase: 100,
  fastClear: 75, // under 2 minutes
  steadyClear: 40, // under 4 minutes
  preciseCasting: 25, // at most 2 failed casts
} as const;

export { levelInfo, xpForNextLevel, type LevelInfo } from "../../../shared/levels";

/** Bonus XP awarded when the Relic is claimed. */
export function completionBonus(run: RunState, timeMs: number): { label: string; xp: number }[] {
  const items: { label: string; xp: number }[] = [{ label: "Relic restored", xp: XP_REWARDS.relic }];
  items.push({ label: "Every shard recovered", xp: XP_REWARDS.completionBase });
  if (timeMs < 120_000) items.push({ label: "Swift explorer (< 2 min)", xp: XP_REWARDS.fastClear });
  else if (timeMs < 240_000) items.push({ label: "Steady explorer (< 4 min)", xp: XP_REWARDS.steadyClear });
  if (run.failedCasts <= 2) items.push({ label: "Precise casting", xp: XP_REWARDS.preciseCasting });
  return items;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
