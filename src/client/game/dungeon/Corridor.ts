import { TILE, type Point } from "../../types/game";

/** Carve a one-tile wide L-shaped corridor between two points. Room tiles are never overwritten. */
export function carveCorridor(
  tiles: Uint8Array,
  width: number,
  from: Point,
  to: Point,
  horizontalFirst: boolean,
): void {
  const carve = (x: number, y: number) => {
    const idx = y * width + x;
    if (tiles[idx] === TILE.WALL) tiles[idx] = TILE.CORRIDOR;
  };
  const hLine = (x1: number, x2: number, y: number) => {
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) carve(x, y);
  };
  const vLine = (y1: number, y2: number, x: number) => {
    for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) carve(x, y);
  };
  if (horizontalFirst) {
    hLine(from.x, to.x, from.y);
    vLine(from.y, to.y, to.x);
  } else {
    vLine(from.y, to.y, from.x);
    hLine(from.x, to.x, to.y);
  }
}
