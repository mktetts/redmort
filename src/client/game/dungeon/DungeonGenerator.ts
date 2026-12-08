import { DUNGEON_CONFIG as CFG } from "../../data/dungeonConfig";
import { OBJECTS } from "../../data/objects";
import { TILE, type Dungeon, type DungeonObject, type ObjectKind, type PieceSlot, type Room } from "../../types/game";
import { carveCorridor } from "./Corridor";
import { allFloorReachable, floodDistances, tileAt } from "./grid";
import { createRng, randomSeed, type Rng } from "./rng";
import { connectRooms, createRoom, roomContains, roomsOverlap } from "./Room";

/**
 * Generate a fully connected dungeon with `pieceCount` Relic pieces hidden in objects across its chambers.
 * Every attempt is validated (connectivity, enough piece holders); failing attempts are retried
 * with a derived seed so the same input always produces the same dungeon.
 */
export function generateDungeon(seed: number = randomSeed(), pieceCount = 6): Dungeon {
  for (let attempt = 0; attempt < CFG.maxGenerationAttempts; attempt++) {
    const dungeon = tryGenerate(seed, createRng(seed * 31 + attempt * 7919), pieceCount);
    if (dungeon) return dungeon;
  }
  throw new Error(`Could not generate a valid dungeon for seed ${seed}`);
}

function tryGenerate(seed: number, rng: Rng, pieceCount: number): Dungeon | null {
  const W = CFG.width;
  const H = CFG.height;
  const tiles = new Uint8Array(W * H); // all walls

  // 1. Random, non-overlapping rooms.
  const rooms: Room[] = [];
  const targetRooms = rng.int(CFG.minRooms, CFG.maxRooms);
  for (let i = 0; i < CFG.roomAttempts && rooms.length < targetRooms; i++) {
    const w = rng.int(CFG.roomMinW, CFG.roomMaxW);
    const h = rng.int(CFG.roomMinH, CFG.roomMaxH);
    const rect = { x: rng.int(2, W - w - 2), y: rng.int(2, H - h - 2), w, h };
    if (rooms.some(r => roomsOverlap(r, rect, CFG.roomPadding))) continue;
    rooms.push(createRoom(rooms.length, rect));
  }
  if (rooms.length < CFG.minRooms) return null;
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[y * W + x] = TILE.ROOM;
  }

  // 2. Corridors along an MST (+ a few loops).
  for (const [a, b] of connectRooms(rooms, CFG.extraConnections, rng.next)) {
    carveCorridor(tiles, W, { x: a.cx, y: a.cy }, { x: b.cx, y: b.cy }, rng.chance(0.5));
  }

  const grid = { tiles, width: W, height: H };
  const startRoom = rng.pick(rooms);
  const start = { x: startRoom.cx, y: startRoom.cy };
  if (!allFloorReachable(grid, start)) return null;

  const roomOf = (x: number, y: number) => rooms.find(r => roomContains(r, x, y));
  const nearCorridor = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (tileAt(tiles, W, H, x + dx, y + dy) === TILE.CORRIDOR) return true;
    return false;
  };

  // 4. Objects. Blocking objects are placed one at a time and kept only if the dungeon stays fully connected.
  const objects: DungeonObject[] = [];
  const blocked = new Set<number>();
  const occupied = new Set<number>();
  const farFromObjects = (x: number, y: number) =>
    objects.every(o => Math.max(Math.abs(o.tx - x), Math.abs(o.ty - y)) >= 2);

  const tryPlace = (room: Room, kind: ObjectKind, extra: Partial<DungeonObject> = {}): DungeonObject | null => {
    const candidates: { x: number; y: number }[] = [];
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (x === start.x && y === start.y) continue;
        if (nearCorridor(x, y) || !farFromObjects(x, y)) continue;
        candidates.push({ x, y });
      }
    }
    rng.shuffle(candidates);
    // Prefer tiles hugging a wall for furniture-like objects.
    candidates.sort((a, b) => wallScore(b.x, b.y) - wallScore(a.x, a.y));
    for (const c of candidates.slice(0, 12)) {
      const idx = c.y * W + c.x;
      blocked.add(idx);
      if (allFloorReachable(grid, start, blocked)) {
        const obj: DungeonObject = { id: `o${objects.length}`, kind, tx: c.x, ty: c.y, roomId: room.id, ...extra };
        objects.push(obj);
        occupied.add(idx);
        return obj;
      }
      blocked.delete(idx);
    }
    return null;
  };
  const wallScore = (x: number, y: number) => {
    let s = 0;
    if (tileAt(tiles, W, H, x, y - 1) === TILE.WALL) s += 2;
    if (tileAt(tiles, W, H, x - 1, y) === TILE.WALL) s += 1;
    if (tileAt(tiles, W, H, x + 1, y) === TILE.WALL) s += 1;
    return s + rng.next();
  };

  const kindPool = (Object.values(OBJECTS) as (typeof OBJECTS)[ObjectKind][])
    .filter(o => o.weight > 0)
    .map(o => ({ item: o.kind, weight: o.weight }));
  for (const room of rooms) {
    if (room.id === startRoom.id) continue;
    const area = room.w * room.h;
    // Enough objects that the piece holders hide among decoys.
    const count = rng.int(2, 3) + (area > 55 ? 1 : 0);
    for (let i = 0; i < count; i++) tryPlace(room, rng.weighted(kindPool));
  }

  // Charging shrines, in chambers away from the entrance.
  for (const room of rng.shuffle(rooms.filter(r => r.id !== startRoom.id)).slice(0, CFG.shrines)) tryPlace(room, "shrine");

  // 5. Hex-rune traps (non-blocking).
  const trapCount = rng.int(CFG.minTraps, CFG.maxTraps);
  const trapCandidates: { x: number; y: number }[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = tileAt(tiles, W, H, x, y);
      if (v !== TILE.ROOM && v !== TILE.CORRIDOR) continue;
      if (occupied.has(y * W + x)) continue;
      if (roomContains(startRoom, x, y)) continue;
      if (Math.abs(x - start.x) + Math.abs(y - start.y) < 6) continue;
      trapCandidates.push({ x, y });
    }
  }
  rng.shuffle(trapCandidates);
  let traps = 0;
  for (const c of trapCandidates) {
    if (traps >= trapCount) break;
    if (!farFromObjects(c.x, c.y)) continue;
    objects.push({ id: `o${objects.length}`, kind: "trap", tx: c.x, ty: c.y, roomId: roomOf(c.x, c.y)?.id ?? -1 });
    occupied.add(c.y * W + c.x);
    traps++;
  }

  // 6. Dark rooms.
  const darkPool = rng.shuffle(rooms.filter(r => r.id !== startRoom.id));
  const darkCount = rng.int(CFG.minDarkRooms, CFG.maxDarkRooms);
  darkPool.slice(0, darkCount).forEach(r => (r.dark = true));

  // 7. Relic pieces, one per holder, spread over as many different chambers as possible.
  const holders = rng.shuffle(objects.filter(o => OBJECTS[o.kind].clueHolder));
  if (holders.length < pieceCount) return null;
  const chosen: DungeonObject[] = [];
  const usedRooms = new Set<number>();
  for (const o of holders) {
    if (chosen.length < pieceCount && !usedRooms.has(o.roomId)) {
      chosen.push(o);
      usedRooms.add(o.roomId);
    }
  }
  for (const o of holders) if (chosen.length < pieceCount && !chosen.includes(o)) chosen.push(o);
  const order = rng.shuffle(Array.from({ length: pieceCount }, (_, i) => i));
  const pieces: PieceSlot[] = chosen.map((o, k) => {
    o.pieceIndex = order[k]!;
    const room = rooms[o.roomId]!;
    const def = OBJECTS[o.kind];
    return {
      index: o.pieceIndex,
      objectId: o.id,
      roomId: o.roomId,
      holder: `${def.article} ${def.label.toLowerCase()}`,
      direction: compassDirection(room.cx - start.x, room.cy - start.y),
    };
  });
  pieces.sort((a, b) => a.index - b.index);

  return {
    seed,
    width: W,
    height: H,
    tiles,
    rooms,
    start,
    startRoomId: startRoom.id,
    objects,
    pieces,
    collected: [],
    pieceHp: pieces.map(() => 1),
    guards: pieces.map(() => 0),
  };
}

function compassDirection(dx: number, dy: number): string {
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI; // 0 = east, 90 = north
  const names = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"];
  const idx = Math.round(((angle + 360) % 360) / 45) % 8;
  return names[idx]!;
}
