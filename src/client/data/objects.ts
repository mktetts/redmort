import type { ObjectKind } from "../types/game";

export interface ObjectDef {
  kind: ObjectKind;
  label: string;
  article: string;
  /** Text shown when the player inspects the object. */
  description: string;
  /** Whether the object blocks movement. */
  blocking: boolean;
  /** Can hide a Relic piece. */
  clueHolder: boolean;
  /** Relative spawn weight for random placement (0 = never placed randomly). */
  weight: number;
}

export const OBJECTS: Record<ObjectKind, ObjectDef> = {
  bookshelf: {
    kind: "bookshelf",
    label: "Bookshelf",
    article: "an ancient",
    description: "Towering shelves of crumbling tomes. Blast it apart to see what it hides.",
    blocking: true,
    clueHolder: true,
    weight: 3,
  },
  chest: {
    kind: "chest",
    label: "Chest",
    article: "an iron-banded",
    description: "An iron-banded chest. A few blasts would crack it open.",
    blocking: true,
    clueHolder: true,
    weight: 3,
  },
  crate: {
    kind: "crate",
    label: "Crate",
    article: "a heavy",
    description: "A heavy wooden crate. Something might be packed inside.",
    blocking: true,
    clueHolder: true,
    weight: 2,
  },
  statue: {
    kind: "statue",
    label: "Statue",
    article: "a weathered stone",
    description: "A weathered stone guardian. Its hollow pedestal could hold a secret.",
    blocking: true,
    clueHolder: true,
    weight: 2,
  },
  trap: {
    kind: "trap",
    label: "Hex Spikes",
    article: "a cursed",
    description: "Cursed spikes snap up from a pulsing hex-rune. They wound anyone who crosses. One blast breaks the hex.",
    blocking: false,
    clueHolder: false,
    weight: 0,
  },
  shrine: {
    kind: "shrine",
    label: "Charging Shrine",
    article: "a glowing",
    description: "A font of raw magic. Press E (or Inspect) to fill your wand to the brim — once.",
    blocking: true,
    clueHolder: false,
    weight: 0,
  },
};
