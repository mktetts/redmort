/** Playable heroes, drawn from 0x72's DungeonTileset II character sprites (CC0). */
export interface HeroDef {
  /** Sprite prefix in the sheet, e.g. "wizzard_m" → wizzard_m_idle_anim_f0. */
  sprite:
    | "wizzard_m"
    | "wizzard_f"
    | "elf_m"
    | "elf_f"
    | "knight_m"
    | "knight_f"
    | "lizard_m"
    | "lizard_f"
    | "dwarf_m"
    | "dwarf_f";
  name: string;
  title: string;
  lore: string;
  /** Sheet position of idle frame 0 (frames are 16x28, laid out horizontally; run frames follow at x + 64). */
  x: number;
  y: number;
  aura: string;
}

export const HEROES: HeroDef[] = [
  {
    sprite: "wizzard_m",
    name: "Archmage",
    title: "Keeper of the Old Words",
    lore: "Has read every grimoire twice and still carries the overdue ones.",
    x: 128,
    y: 164,
    aura: "#9dbbff",
  },
  {
    sprite: "wizzard_f",
    name: "Sorceress",
    title: "Weaver of Wards",
    lore: "Her protective charms have never once been breached.",
    x: 128,
    y: 132,
    aura: "#ff9ad5",
  },
  {
    sprite: "elf_m",
    name: "Elven Ranger-Mage",
    title: "Tracker of Hidden Things",
    lore: "Notices the one loose brick in a wall of thousands.",
    x: 128,
    y: 36,
    aura: "#7dffb4",
  },
  {
    sprite: "elf_f",
    name: "Elven Seer",
    title: "Reader of Runes",
    lore: "Sees the sigil before the sigil sees her.",
    x: 128,
    y: 4,
    aura: "#ffe9a3",
  },
  {
    sprite: "knight_m",
    name: "Iron Templar",
    title: "Sworn Shield of the Vaults",
    lore: "Has walked into every trap in the castle, and out again.",
    x: 128,
    y: 100,
    aura: "#ffb36b",
  },
  {
    sprite: "knight_f",
    name: "Dawn Paladin",
    title: "Lantern of the Deep Halls",
    lore: "Carries the morning into places that have never seen it.",
    x: 128,
    y: 68,
    aura: "#ffd1f0",
  },
  {
    sprite: "lizard_m",
    name: "Swamp Shaman",
    title: "Speaker for Cold Blood",
    lore: "Smells a hidden shard through three walls and a moat.",
    x: 128,
    y: 228,
    aura: "#9dff6b",
  },
  {
    sprite: "lizard_f",
    name: "Bog Witch",
    title: "Brewer of Marsh Hexes",
    lore: "Her brews are foul, but they have never once failed.",
    x: 128,
    y: 196,
    aura: "#6bffd8",
  },
  {
    sprite: "dwarf_m",
    name: "Dwarven Runesmith",
    title: "Hammer of the Deep Forge",
    lore: "Can tell a hollow brick by the sound of his own footsteps.",
    x: 128,
    y: 292,
    aura: "#ff7a5c",
  },
  {
    sprite: "dwarf_f",
    name: "Dwarven Delver",
    title: "Finder of Lost Seams",
    lore: "Has mapped more tunnels than the people who dug them.",
    x: 128,
    y: 260,
    aura: "#ffcf5c",
  },
];

export function heroFor(avatar: number): HeroDef {
  return HEROES[((avatar % HEROES.length) + HEROES.length) % HEROES.length]!;
}
