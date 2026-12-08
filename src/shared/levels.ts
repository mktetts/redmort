/** Player levels and rank titles, from lifetime earned XP. Shared by the game and the server (flair). */
const LEVEL_TITLES = [
  'Novice Apprentice',
  'Candle-Bearer',
  'Initiate of Runes',
  'Seeker of Secrets',
  'Spellwright',
  'Warden of the Vaults',
  'Arcanist',
  'Relic Hunter',
  'Master of Shadows',
  'Archmage',
];

/** XP needed to go from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return 150 + (level - 1) * 100;
}

export interface LevelInfo {
  level: number;
  title: string;
  xpIntoLevel: number;
  xpForNext: number;
  progress: number;
}

export function levelInfo(totalXp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpForNextLevel(level)) {
    remaining -= xpForNextLevel(level);
    level++;
  }
  const xpForNext = xpForNextLevel(level);
  return {
    level,
    title: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)]!,
    xpIntoLevel: remaining,
    xpForNext,
    progress: remaining / xpForNext,
  };
}
