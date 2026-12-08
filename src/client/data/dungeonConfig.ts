export const DUNGEON_CONFIG = {
  width: 58,
  height: 42,
  minRooms: 8,
  maxRooms: 12,
  roomMinW: 6,
  roomMaxW: 11,
  roomMinH: 5,
  roomMaxH: 8,
  roomPadding: 2,
  roomAttempts: 400,
  extraConnections: 2,
  minTraps: 2,
  maxTraps: 4,
  // Dark rooms needed a light spell; with a single wand blast every chamber is lit.
  minDarkRooms: 0,
  maxDarkRooms: 0,
  /** Charging shrines hidden around the castle. */
  shrines: 3,
  maxGenerationAttempts: 60,
} as const;

/** Pixel size of a single tile in the Phaser world. */
export const TILE_SIZE = 32;
