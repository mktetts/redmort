import type { CollectedRelic, PlayerProfile } from "../../shared/profile";
export type { CollectedRelic, PlayerProfile };
// Shared game types used by both the React UI and the Phaser game.

export type ObjectKind = "bookshelf" | "chest" | "crate" | "statue" | "trap" | "shrine";

export type MessageTone = "info" | "success" | "warn" | "magic" | "danger";

/** Raw tile values stored in Dungeon.tiles. */
export const TILE = {
  WALL: 0,
  ROOM: 1,
  CORRIDOR: 2,
} as const;
export type TileValue = (typeof TILE)[keyof typeof TILE];

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Room extends Rect {
  id: number;
  cx: number;
  cy: number;
  dark: boolean;
}

/** Where one Relic piece is hidden. */
export interface PieceSlot {
  /** Piece index in the sliced picture (row-major). */
  index: number;
  objectId: string;
  roomId: number;
  /** What hides it, e.g. "an iron-banded chest". */
  holder: string;
  /** Compass direction of its chamber from the entrance. */
  direction: string;
}

export interface DungeonObject {
  id: string;
  kind: ObjectKind;
  tx: number;
  ty: number;
  roomId: number;
  /** Relic piece hidden in this object, freed by casting the right spell. */
  pieceIndex?: number;
}

export interface Dungeon {
  seed: number;
  width: number;
  height: number;
  /** Row-major grid of TILE values. */
  tiles: Uint8Array;
  rooms: Room[];
  start: Point;
  startRoomId: number;
  objects: DungeonObject[];
  pieces: PieceSlot[];
  /** Pieces already found on an earlier visit (their objects start emptied). */
  collected: number[];
  /** Hits (at wand power 1) to break each piece's holder, by piece index. */
  pieceHp: number[];
  /** Monsters guarding each piece, by piece index; they wake when the hero comes near. */
  guards: number[];
}



export interface RunState {
  seed: number;
  startedAt: number;
  completedAt: number | null;
  /** Pieces found, in the order they were found. */
  found: number[];

  spellsCast: number;
  failedCasts: number;
  puzzlesSolved: number;
  trapsTriggered: number;
  xpEarned: number;
}

export interface RunSummary {
  seed: number;
  timeMs: number;
  piecesFound: number;
  pieceCount: number;
  spellsCast: number;
  failedCasts: number;
  bonus: { label: string; xp: number }[];
  totalRunXp: number;
  leveledTo: number | null;
}
