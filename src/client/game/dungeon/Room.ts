import type { Rect, Room } from "../../types/game";

export function createRoom(id: number, rect: Rect): Room {
  return {
    id,
    ...rect,
    cx: rect.x + Math.floor(rect.w / 2),
    cy: rect.y + Math.floor(rect.h / 2),
    dark: false,
  };
}

export function roomsOverlap(a: Rect, b: Rect, padding: number): boolean {
  return (
    a.x - padding < b.x + b.w && a.x + a.w + padding > b.x && a.y - padding < b.y + b.h && a.y + a.h + padding > b.y
  );
}

export function roomContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}

/**
 * Minimum spanning tree (Prim) over room centres, plus a few extra edges for loops.
 * Guarantees every room is connected to every other.
 */
export function connectRooms(rooms: Room[], extra: number, rand: () => number): [Room, Room][] {
  const edges: [Room, Room][] = [];
  if (rooms.length < 2) return edges;
  const dist = (a: Room, b: Room) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
  const inTree = new Set<number>([rooms[0]!.id]);
  while (inTree.size < rooms.length) {
    let best: [Room, Room] | null = null;
    let bestD = Infinity;
    for (const a of rooms) {
      if (!inTree.has(a.id)) continue;
      for (const b of rooms) {
        if (inTree.has(b.id)) continue;
        const d = dist(a, b);
        if (d < bestD) {
          bestD = d;
          best = [a, b];
        }
      }
    }
    if (!best) break;
    edges.push(best);
    inTree.add(best[1].id);
  }
  // Extra loop edges between nearby rooms that are not already connected.
  const key = (a: Room, b: Room) => (a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`);
  const existing = new Set(edges.map(([a, b]) => key(a, b)));
  const candidates: [Room, Room][] = [];
  for (const a of rooms) {
    for (const b of rooms) {
      if (a.id >= b.id || existing.has(key(a, b))) continue;
      if (dist(a, b) < 26) candidates.push([a, b]);
    }
  }
  for (let i = 0; i < extra && candidates.length > 0; i++) {
    const idx = Math.floor(rand() * candidates.length);
    edges.push(candidates.splice(idx, 1)[0]!);
  }
  return edges;
}
