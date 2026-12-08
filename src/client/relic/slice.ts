import { PICTURE_SIZE, type RelicDef } from "../../shared/relic";
import { createRng } from "../game/dungeon/rng";

/**
 * Jigsaw slicing. The square picture is cut into rows x cols pieces with interlocking tabs. Every
 * internal edge gets one tab whose side is chosen from the Relic seed, so a Relic always slices
 * the same way. Paths are in picture pixels (0..PICTURE_SIZE) and work in SVG and canvas (Path2D).
 */
export interface Piece {
  index: number;
  row: number;
  col: number;
  path: string;
  /** Cell bounds without tabs. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One tab on a unit edge (t along the edge, n out of it), symmetric about t = 0.5 so both neighbours trace the same curve. */
const TAB: [number, number][][] = [
  [[0.25, 0], [0.4, 0.02], [0.38, 0.1]],
  [[0.34, 0.22], [0.42, 0.3], [0.5, 0.3]],
  [[0.58, 0.3], [0.66, 0.22], [0.62, 0.1]],
  [[0.6, 0.02], [0.75, 0], [1, 0]],
];

const f = (v: number) => Math.round(v * 100) / 100;

/** Path commands from a to b (the start point is already current). `nx, ny`: physical tab direction (0 = flat edge). */
function edge(ax: number, ay: number, bx: number, by: number, nx: number, ny: number, tab: number): string {
  if (nx === 0 && ny === 0) return `L${f(bx)} ${f(by)}`;
  const pt = ([t, n]: [number, number]) => `${f(ax + (bx - ax) * t + nx * n * tab)} ${f(ay + (by - ay) * t + ny * n * tab)}`;
  return TAB.map(seg => `C${seg.map(pt).join(" ")}`).join(" ");
}

export function slicePieces(h: Pick<RelicDef, "rows" | "cols" | "seed">, size = PICTURE_SIZE): Piece[] {
  const { rows, cols } = h;
  const rng = createRng(h.seed ^ 0x7ab5);
  const w = size / cols;
  const hh = size / rows;
  const tab = Math.min(w, hh);
  // Tab sides: horizontal edges (between rows r-1 and r) and vertical edges (between cols c-1 and c).
  const hs = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols }, () => (r === 0 || r === rows ? 0 : rng.chance(0.5) ? 1 : -1)));
  const vs = Array.from({ length: rows }, () => Array.from({ length: cols + 1 }, (_, c) => (c === 0 || c === cols ? 0 : rng.chance(0.5) ? 1 : -1)));
  const pieces: Piece[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x0 = c * w, y0 = r * hh, x1 = x0 + w, y1 = y0 + hh;
      const path = [
        `M${f(x0)} ${f(y0)}`,
        edge(x0, y0, x1, y0, 0, hs[r]![c]!, tab),
        edge(x1, y0, x1, y1, vs[r]![c + 1]!, 0, tab),
        edge(x1, y1, x0, y1, 0, hs[r + 1]![c]!, tab),
        edge(x0, y1, x0, y0, vs[r]![c]!, 0, tab),
        "Z",
      ].join(" ");
      pieces.push({ index: r * cols + c, row: r, col: c, path, x: x0, y: y0, w, h: hh });
    }
  return pieces;
}

/** Draws an emoji on the Relic backdrop so every piece — corners too — shows something when found. */
function emojiPicture(emoji: string, size: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const bg = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.72);
  bg.addColorStop(0, "#3a0d0b");
  bg.addColorStop(0.6, "#1a0606");
  bg.addColorStop(1, "#070303");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  // A rune circle behind the emoji.
  ctx.strokeStyle = "rgba(159, 224, 122, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = "rgba(192, 38, 43, 0.5)";
    ctx.beginPath();
    ctx.arc(size / 2 + Math.cos(a) * size * 0.42, size / 2 + Math.sin(a) * size * 0.42, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.round(size * 0.6)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.shadowColor = "rgba(255, 60, 40, 0.6)";
  ctx.shadowBlur = size * 0.08;
  ctx.fillText(emoji, size / 2, size / 2 + size * 0.03);
  return c;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load the Relic picture"));
    img.src = src;
  });
}

/** The whole Relic picture as a canvas (emoji or drawing). */
export async function renderPicture(h: RelicDef, size = PICTURE_SIZE): Promise<HTMLCanvasElement> {
  if (h.image) {
    const img = await loadImage(h.image);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    c.getContext("2d")!.drawImage(img, 0, 0, size, size);
    return c;
  }
  return emojiPicture(h.emoji ?? "❔", size);
}

/** One canvas per piece (cropped to the piece with its tabs), for the in-dungeon animation. */
export function pieceCanvases(picture: HTMLCanvasElement, pieces: Piece[]): HTMLCanvasElement[] {
  const scale = picture.width / PICTURE_SIZE;
  return pieces.map(p => {
    const pad = Math.min(p.w, p.h) * 0.32;
    const c = document.createElement("canvas");
    c.width = Math.ceil((p.w + pad * 2) * scale);
    c.height = Math.ceil((p.h + pad * 2) * scale);
    const ctx = c.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(pad - p.x, pad - p.y);
    const path = new Path2D(p.path);
    ctx.save();
    ctx.clip(path);
    ctx.drawImage(picture, 0, 0, PICTURE_SIZE, PICTURE_SIZE);
    ctx.restore();
    ctx.strokeStyle = "#ffe9a3";
    ctx.lineWidth = 2.5;
    ctx.stroke(path);
    return c;
  });
}
