import * as Phaser from "phaser";
import { HEROES } from "../data/heroes";
import { DT2_FRAMES, type Dt2Frame } from "./assets/dungeonTilesetFrames";
import { MONSTER_FRAME_X, MONSTERS } from "./monsters";
import { createRng } from "./dungeon/rng";

/**
 * Game art. Dungeon tiles, chests, crates, spikes and heroes come from 0x72's
 * DungeonTileset II (CC0), upscaled 2x with nearest-neighbour filtering to our 32px grid.
 * A few magical props with no equivalent in the pack (bookshelf, statue, Relic, sigils,
 * spell effects) are drawn procedurally in a matching palette.
 */

export const SHEET_KEY = "dt2";

export const TILESET = {
  key: "tiles",
  FLOOR_FIRST: 0, // 0..7 = floor_1..floor_8
  FACE_PLAIN: 8,
  FACE_HOLE_1: 9,
  FACE_HOLE_2: 10,
  FACE_BANNER_FIRST: 11, // 11..14 = red, blue, green, yellow banners
  WALL_TOP: 15,
  ROCK_FIRST: 16, // 16..31 = rock with rims; +1 N, +2 E, +4 S, +8 W borders floor
  VOID: 32,
  count: 33,
} as const;

export const COLLIDING_TILES = Array.from(
  { length: TILESET.count - TILESET.FACE_PLAIN },
  (_, i) => TILESET.FACE_PLAIN + i,
);

const S = 32;
type Ctx = CanvasRenderingContext2D;

function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
}

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Draws a sheet frame at 2x into ctx at (dx, dy). */
function blit(ctx: Ctx, sheet: CanvasImageSource, frame: Dt2Frame, dx: number, dy: number) {
  const [x, y, w, h] = DT2_FRAMES[frame];
  ctx.drawImage(sheet, x, y, w, h, dx, dy, w * 2, h * 2);
}

/** Creates a standalone 2x texture from one sheet frame. */
function frameTexture(scene: Phaser.Scene, sheet: CanvasImageSource, key: string, frame: Dt2Frame) {
  const [, , w, h] = DT2_FRAMES[frame];
  canvasTexture(scene, key, w * 2, h * 2, ctx => blit(ctx, sheet, frame, 0, 0));
}

const ROCK = "#1b1622";
const RIM = "#5c5155";
const RIM_HI = "#8a7d7a";

function drawRock(ctx: Ctx, ox: number, mask: number) {
  rect(ctx, ROCK, ox, 0, S, S);
  const rng = createRng(1000 + mask);
  for (let i = 0; i < 6; i++) rect(ctx, "#221c2b", ox + rng.int(2, 28), rng.int(2, 28), 2, 2);
  if (mask & 1) {
    rect(ctx, RIM, ox, 0, S, 4);
    rect(ctx, RIM_HI, ox, 0, S, 2);
  }
  if (mask & 2) {
    rect(ctx, RIM, ox + S - 4, 0, 4, S);
    rect(ctx, RIM_HI, ox + S - 2, 0, 2, S);
  }
  if (mask & 4) rect(ctx, RIM, ox, S - 4, S, 4);
  if (mask & 8) {
    rect(ctx, RIM, ox, 0, 4, S);
    rect(ctx, RIM_HI, ox, 0, 2, S);
  }
}

function drawTileset(ctx: Ctx, sheet: CanvasImageSource) {
  const floors: Dt2Frame[] = ["floor_1", "floor_2", "floor_3", "floor_4", "floor_5", "floor_6", "floor_7", "floor_8"];
  floors.forEach((f, i) => blit(ctx, sheet, f, (TILESET.FLOOR_FIRST + i) * S, 0));
  const faces: Dt2Frame[] = [
    "wall_mid",
    "wall_hole_1",
    "wall_hole_2",
    "wall_banner_red",
    "wall_banner_blue",
    "wall_banner_green",
    "wall_banner_yellow",
  ];
  faces.forEach((f, i) => blit(ctx, sheet, f, (TILESET.FACE_PLAIN + i) * S, 0));
  // Wall top: dark rock behind the sheet's rim piece.
  rect(ctx, ROCK, TILESET.WALL_TOP * S, 0, S, S);
  blit(ctx, sheet, "wall_top_mid", TILESET.WALL_TOP * S, 0);
  for (let mask = 0; mask < 16; mask++) drawRock(ctx, (TILESET.ROCK_FIRST + mask) * S, mask);
  rect(ctx, "#0b0910", TILESET.VOID * S, 0, S, S);
}

function drawBookshelf(ctx: Ctx) {
  rect(ctx, "#3a2414", 2, 0, 28, 32);
  rect(ctx, "#5a3a22", 3, 1, 26, 30);
  const colors = ["#8c2f39", "#2f5d8c", "#3f7a4a", "#b08a3a", "#6b3f8c", "#a8552f"];
  const rng = createRng(7);
  [3, 12, 21].forEach(y => {
    rect(ctx, "#2a190d", 4, y, 24, 8);
    let x = 5;
    while (x < 27) {
      const w = rng.int(2, 3);
      const h = rng.int(5, 7);
      rect(ctx, rng.pick(colors), x, y + 8 - h, w, h);
      rect(ctx, "rgba(255,255,255,0.15)", x, y + 8 - h, 1, h);
      x += w + (rng.chance(0.2) ? 1 : 0);
    }
    rect(ctx, "#6e4a2c", 3, y + 8, 26, 1);
  });
  rect(ctx, "rgba(0,0,0,0.35)", 2, 30, 28, 2);
}

function drawStatue(ctx: Ctx) {
  rect(ctx, "rgba(0,0,0,0.35)", 5, 28, 22, 3);
  rect(ctx, "#4c4858", 6, 22, 20, 7); // pedestal
  rect(ctx, "#5e596c", 6, 22, 20, 2);
  rect(ctx, "#6d6880", 11, 10, 10, 12); // body
  rect(ctx, "#7d7892", 11, 10, 3, 12);
  rect(ctx, "#6d6880", 8, 12, 3, 8); // arms
  rect(ctx, "#6d6880", 21, 12, 3, 8);
  rect(ctx, "#7d7892", 12, 3, 8, 7); // head
  rect(ctx, "#3c3848", 13, 6, 2, 1);
  rect(ctx, "#3c3848", 17, 6, 2, 1);
  rect(ctx, "#5a556a", 11, 2, 10, 2); // hood
}

function drawTrap(ctx: Ctx, armed: boolean) {
  const col = armed ? "rgba(255,70,140,0.9)" : "rgba(120,110,140,0.5)";
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(16, 16, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
    const x = 16 + Math.cos(a) * 10;
    const y = 16 + Math.sin(a) * 10;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawRelic(ctx: Ctx) {
  // A dark locket on a gold chain.
  ctx.strokeStyle = "#e8c46a";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(16, 9, 7, Math.PI, 0);
  ctx.stroke();
  const g = ctx.createRadialGradient(16, 18, 1, 16, 18, 10);
  g.addColorStop(0, "#fff3b0");
  g.addColorStop(0.35, "#e8c46a");
  g.addColorStop(1, "#8a6420");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(16, 18, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1f7a4a";
  ctx.beginPath();
  ctx.arc(16, 18, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7dffb4";
  ctx.fillRect(14, 16, 2, 2);
}

function drawSigil(ctx: Ctx) {
  ctx.strokeStyle = "#7dffb4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  // a serpentine "S" sigil inside a ring
  ctx.arc(16, 16, 13, 0, Math.PI * 2);
  ctx.moveTo(22, 9);
  ctx.bezierCurveTo(10, 5, 8, 15, 16, 16);
  ctx.bezierCurveTo(24, 17, 22, 27, 10, 23);
  ctx.stroke();
}

function drawRunes(ctx: Ctx) {
  ctx.strokeStyle = "#7fe7ff";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(6, 8);
  ctx.lineTo(10, 16);
  ctx.lineTo(6, 24);
  ctx.moveTo(14, 8);
  ctx.lineTo(18, 8);
  ctx.lineTo(16, 24);
  ctx.moveTo(22, 10);
  ctx.lineTo(26, 16);
  ctx.lineTo(22, 22);
  ctx.lineTo(26, 22);
  ctx.stroke();
}

function drawScroll(ctx: Ctx) {
  rect(ctx, "#f1e2b8", 6, 6, 12, 12);
  rect(ctx, "#d9c38c", 4, 5, 16, 2);
  rect(ctx, "#d9c38c", 4, 17, 16, 2);
  rect(ctx, "#8a6a3a", 8, 9, 8, 1);
  rect(ctx, "#8a6a3a", 8, 12, 6, 1);
  rect(ctx, "#8a6a3a", 8, 15, 7, 1);
}

function drawTorch(ctx: Ctx) {
  rect(ctx, "#4a3420", 7, 9, 2, 7);
  rect(ctx, "#6b4a2a", 5, 8, 6, 2);
  rect(ctx, "#ffb347", 6, 3, 4, 5);
  rect(ctx, "#fff3b0", 7, 4, 2, 3);
}

function radial(ctx: Ctx, size: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

export function generateTextures(scene: Phaser.Scene): void {
  const sheet = scene.textures.get(SHEET_KEY).getSourceImage() as HTMLImageElement;

  // Guard monsters: 4 idle + 4 run frames each, at 2x.
  for (const m of MONSTERS) {
    for (let f = 0; f < 8; f++) {
      const key = `${m.key}-${f < 4 ? "idle" : "run"}-${f % 4}`;
      canvasTexture(scene, key, 32, m.h * 2, ctx => ctx.drawImage(sheet, MONSTER_FRAME_X + f * 16, m.y, 16, m.h, 0, 0, 32, m.h * 2));
    }
  }
  frameTexture(scene, sheet, "shrine", "flask_big_blue");
  canvasTexture(scene, TILESET.key, S * TILESET.count, S, ctx => drawTileset(ctx, sheet));

  // Heroes: idle + run cycles (4 frames each).
  for (const hero of HEROES) {
    for (let f = 0; f < 4; f++) {
      frameTexture(scene, sheet, `${hero.sprite}-idle-${f}`, `${hero.sprite}_idle_anim_f${f}` as Dt2Frame);
      frameTexture(scene, sheet, `${hero.sprite}-run-${f}`, `${hero.sprite}_run_anim_f${f}` as Dt2Frame);
    }
  }
  frameTexture(scene, sheet, "chest", "chest_full_open_anim_f0");
  frameTexture(scene, sheet, "chest-open", "chest_empty_open_anim_f2");
  frameTexture(scene, sheet, "chest-open-full", "chest_full_open_anim_f2");
  frameTexture(scene, sheet, "crate", "crate");
  for (let f = 0; f < 4; f++) frameTexture(scene, sheet, `spikes-${f}`, `floor_spikes_anim_f${f}` as Dt2Frame);
  canvasTexture(scene, "bookshelf", S, S, drawBookshelf);
  canvasTexture(scene, "statue", S, S, drawStatue);
  canvasTexture(scene, "trap", S, S, ctx => drawTrap(ctx, true));
  canvasTexture(scene, "trap-off", S, S, ctx => drawTrap(ctx, false));
  canvasTexture(scene, "relic", S, S, drawRelic);
  canvasTexture(scene, "sigil", S, S, drawSigil);
  canvasTexture(scene, "runes", S, S, drawRunes);
  canvasTexture(scene, "scroll", 24, 24, drawScroll);
  canvasTexture(scene, "torch", 16, 16, drawTorch);
  canvasTexture(scene, "spark", 8, 8, ctx =>
    radial(ctx, 8, [
      [0, "rgba(255,255,255,1)"],
      [0.5, "rgba(255,255,255,0.6)"],
      [1, "rgba(255,255,255,0)"],
    ]),
  );
  canvasTexture(scene, "glow", 128, 128, ctx =>
    radial(ctx, 128, [
      [0, "rgba(255,255,255,0.55)"],
      [0.4, "rgba(255,255,255,0.18)"],
      [1, "rgba(255,255,255,0)"],
    ]),
  );
  canvasTexture(scene, "vignette", 256, 256, ctx =>
    radial(ctx, 256, [
      [0, "rgba(5,3,10,0)"],
      [0.55, "rgba(5,3,10,0.05)"],
      [1, "rgba(5,3,10,0.85)"],
    ]),
  );
  canvasTexture(scene, "focus-ring", 44, 44, ctx => {
    ctx.strokeStyle = "rgba(232,196,106,0.95)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(22, 22, 19, 0, Math.PI * 2);
    ctx.stroke();
  });
}
