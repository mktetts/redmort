/**
 * Guard monsters, weakest to strongest. Which tier wakes depends on how many shards the hunter already
 * holds: the closer the Relic is to whole, the deadlier its guardians.
 *
 * Frames come from 0x72's DungeonTileset II (CC0): each row has 4 idle then 4 run frames, 16 px wide,
 * bottom-aligned on a 24 px grid starting at x = 368.
 */
export interface MonsterDef {
  key: string;
  name: string;
  /** Top of the frame row in the sheet, and frame height. */
  y: number;
  h: number;
  /** Clicks to kill. */
  hp: number;
  /** Pixels per second. */
  speed: number;
  /** Damage per bite. */
  damage: number;
}

export const MONSTERS: readonly MonsterDef[] = [
  { key: "tiny_zombie", name: "Tiny Zombie", y: 16, h: 16, hp: 1, speed: 52, damage: 6 },
  { key: "goblin", name: "Goblin", y: 40, h: 16, hp: 1, speed: 64, damage: 8 },
  { key: "imp", name: "Imp", y: 64, h: 16, hp: 2, speed: 74, damage: 10 },
  { key: "skelet", name: "Skeleton", y: 88, h: 16, hp: 2, speed: 82, damage: 12 },
  { key: "masked_orc", name: "Masked Orc", y: 152, h: 24, hp: 3, speed: 88, damage: 14 },
  { key: "chort", name: "Chort", y: 272, h: 24, hp: 4, speed: 96, damage: 17 },
];

export const MONSTER_FRAME_X = 368;

/** The tier that wakes when the hunter holds `found` of `total` shards. */
export function monsterFor(found: number, total: number): MonsterDef {
  const t = total <= 1 ? 0 : Math.round((found / (total - 1)) * (MONSTERS.length - 1));
  return MONSTERS[Math.max(0, Math.min(MONSTERS.length - 1, t))]!;
}
