import { TILE_SIZE } from "../../data/dungeonConfig";
import type { Dungeon, Point } from "../../types/game";
import { allFloorReachable, isFloor } from "../dungeon/grid";
import { COLLIDING_TILES, TILESET } from "../textures";

export { COLLIDING_TILES };

export function worldToTile(x: number, y: number): Point {
  return { x: Math.floor(x / TILE_SIZE), y: Math.floor(y / TILE_SIZE) };
}

export function tileCenter(t: Point): Point {
  return { x: t.x * TILE_SIZE + TILE_SIZE / 2, y: t.y * TILE_SIZE + TILE_SIZE / 2 };
}

/**
 * Map dungeon tiles to tileset indices: floor variants, brick wall faces (with the odd hole or
 * banner) under a wall-top rim, rock with rims where it borders floor, and void elsewhere.
 */
export function buildTileIndices(d: Dungeon, rand: () => number): number[][] {
  const floor = (x: number, y: number) => isFloor(d, x, y);
  const rows: number[][] = [];
  for (let y = 0; y < d.height; y++) {
    const row: number[] = [];
    for (let x = 0; x < d.width; x++) {
      const r = rand();
      if (floor(x, y)) {
        row.push(r < 0.78 ? TILESET.FLOOR_FIRST : TILESET.FLOOR_FIRST + 1 + Math.floor(rand() * 7));
        continue;
      }
      if (floor(x, y + 1)) {
        const belowIsRoom = d.tiles[(y + 1) * d.width + x] === 1;
        if (belowIsRoom && r < 0.07) row.push(TILESET.FACE_BANNER_FIRST + Math.floor(rand() * 4));
        else if (r < 0.12) row.push(rand() < 0.5 ? TILESET.FACE_HOLE_1 : TILESET.FACE_HOLE_2);
        else row.push(TILESET.FACE_PLAIN);
        continue;
      }
      if (floor(x, y + 2)) {
        row.push(TILESET.WALL_TOP);
        continue;
      }
      const mask = (floor(x, y - 1) ? 1 : 0) | (floor(x + 1, y) ? 2 : 0) | (floor(x - 1, y) ? 8 : 0);
      let near = mask !== 0;
      for (let dy = -1; dy <= 1 && !near; dy++)
        for (let dx = -1; dx <= 1 && !near; dx++) if (floor(x + dx, y + dy)) near = true;
      row.push(near ? TILESET.ROCK_FIRST + mask : TILESET.VOID);
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Checks whether a blocking object may move to `target` without sealing off
 * any part of the dungeon from the player.
 */
export function canMoveBlocking(
  d: Dungeon,
  target: Point,
  occupiedTiles: ReadonlySet<number>,
  blockingTiles: ReadonlySet<number>,
  movingFrom: Point,
  playerTile: Point,
): boolean {
  if (!isFloor(d, target.x, target.y)) return false;
  const tIdx = target.y * d.width + target.x;
  if (occupiedTiles.has(tIdx)) return false;
  const blocked = new Set(blockingTiles);
  blocked.delete(movingFrom.y * d.width + movingFrom.x);
  blocked.add(tIdx);
  if (blocked.has(playerTile.y * d.width + playerTile.x)) return false;
  return allFloorReachable(d, playerTile, blocked);
}
