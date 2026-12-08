import { expect, test } from "vitest";
import { generateDungeon } from "./DungeonGenerator";
import { allFloorReachable, floodDistances } from "./grid";
import { OBJECTS } from "../../data/objects";

test("generates valid, reachable dungeons with every Relic piece hidden once", () => {
  const layouts = new Set<string>();
  for (let seed = 1000; seed < 1400; seed++) {
    const d = generateDungeon(seed, 6);
    const blocked = new Set(d.objects.filter(o => OBJECTS[o.kind].blocking).map(o => o.ty * d.width + o.tx));
    expect(allFloorReachable(d, d.start, blocked)).toBe(true);
    expect(blocked.has(d.start.y * d.width + d.start.x)).toBe(false);

    // Each piece 0..5 is hidden exactly once, in a holder object the player can reach.
    const holders = d.objects.filter(o => o.pieceIndex !== undefined);
    expect(holders.map(o => o.pieceIndex).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(d.pieces.map(p => p.index)).toEqual([0, 1, 2, 3, 4, 5]);
    const dist = floodDistances(d, d.start, blocked);
    for (const h of holders) {
      expect(OBJECTS[h.kind].clueHolder).toBe(true);
      const reachable = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(
        ([dx, dy]) => (dist[(h.ty + dy!) * d.width + h.tx + dx!] ?? -1) >= 0,
      );
      expect(reachable).toBe(true);
    }
    // Spread out: pieces sit in at least 5 different chambers.
    expect(new Set(holders.map(h => h.roomId)).size).toBeGreaterThanOrEqual(5);
    layouts.add(d.rooms.map(r => `${r.x},${r.y}`).join("|"));
  }
  expect(layouts.size).toBeGreaterThan(390);
  // determinism
  expect(JSON.stringify(generateDungeon(42).objects)).toBe(JSON.stringify(generateDungeon(42).objects));
});
