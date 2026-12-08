import type { Dungeon, PieceSlot, RunState } from "../types/game";

/** `found`: pieces already recovered on an earlier visit. */
export function createRun(seed: number, found: readonly number[] = []): RunState {
  return {
    seed,
    startedAt: Date.now(),
    completedAt: null,
    found: [...found],
    spellsCast: 0,
    failedCasts: 0,
    puzzlesSolved: 0,
    trapsTriggered: 0,
    xpEarned: 0,
  };
}

/** The piece to look for next: the one the Relic sense is drawn to, else the lowest-numbered missing one. */
export function nextPiece(dungeon: Dungeon | null, run: RunState | null, sensed: number | null = null): PieceSlot | undefined {
  if (!dungeon || !run) return undefined;
  const missing = dungeon.pieces.filter(p => !run.found.includes(p.index));
  return missing.find(p => p.index === sensed) ?? missing[0];
}
