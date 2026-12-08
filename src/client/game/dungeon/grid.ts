import { TILE, type Dungeon, type Point } from "../../types/game";

/** Grid helpers shared by the generator and the Phaser scene. */

export function tileAt(tiles: Uint8Array, width: number, height: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= width || y >= height) return TILE.WALL;
  return tiles[y * width + x] ?? TILE.WALL;
}

export function isFloorValue(v: number): boolean {
  return v === TILE.ROOM || v === TILE.CORRIDOR;
}

export function isFloor(d: Pick<Dungeon, "tiles" | "width" | "height">, x: number, y: number): boolean {
  return isFloorValue(tileAt(d.tiles, d.width, d.height, x, y));
}

const DIRS: Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * Breadth-first search over walkable floor, treating `blocked` tile indices as walls.
 * Returns the distance grid (-1 = unreachable).
 */
export function floodDistances(
  d: Pick<Dungeon, "tiles" | "width" | "height">,
  from: Point,
  blocked: ReadonlySet<number> = new Set(),
): Int32Array {
  const { width: W, height: H } = d;
  const dist = new Int32Array(W * H).fill(-1);
  const startIdx = from.y * W + from.x;
  if (!isFloor(d, from.x, from.y) || blocked.has(startIdx)) return dist;
  const queue = new Int32Array(W * H);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  dist[startIdx] = 0;
  while (head < tail) {
    const idx = queue[head++]!;
    const x = idx % W;
    const y = (idx - x) / W;
    const base = dist[idx]!;
    for (const dir of DIRS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nIdx = ny * W + nx;
      if (dist[nIdx] !== -1 || blocked.has(nIdx) || !isFloor(d, nx, ny)) continue;
      dist[nIdx] = base + 1;
      queue[tail++] = nIdx;
    }
  }
  return dist;
}

/** True when every walkable (non-blocked) floor tile is reachable from `from`. */
export function allFloorReachable(
  d: Pick<Dungeon, "tiles" | "width" | "height">,
  from: Point,
  blocked: ReadonlySet<number> = new Set(),
): boolean {
  const dist = floodDistances(d, from, blocked);
  for (let i = 0; i < d.tiles.length; i++) {
    if (isFloorValue(d.tiles[i] ?? TILE.WALL) && !blocked.has(i) && dist[i] === -1) return false;
  }
  return true;
}
