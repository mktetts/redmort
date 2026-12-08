import type { CSSProperties } from "react";
import sheetUrl from "../../assets/0x72/dungeon-tileset-ii.png";
import type { HeroDef } from "../../data/heroes";

const SHEET_SIZE = 512;
const FRAME_W = 16;
const FRAME_H = 28;

interface Props {
  hero: HeroDef;
  scale?: number;
  state?: "idle" | "run";
  animate?: boolean;
  className?: string;
}

/** Renders a hero from the sprite sheet with a CSS steps() animation (no canvas needed). */
export function HeroSprite({ hero, scale = 6, state = "idle", animate = true, className }: Props) {
  const x = hero.x + (state === "run" ? FRAME_W * 4 : 0);
  const style = {
    width: FRAME_W * scale,
    height: FRAME_H * scale,
    backgroundImage: `url(${sheetUrl})`,
    backgroundSize: `${SHEET_SIZE * scale}px ${SHEET_SIZE * scale}px`,
    backgroundPositionX: `${-x * scale}px`,
    backgroundPositionY: `${-hero.y * scale}px`,
    "--from": `${-x * scale}px`,
    "--to": `${-(x + FRAME_W * 4) * scale}px`,
    animation: animate ? `sprite-play ${state === "run" ? 0.45 : 0.75}s steps(4) infinite` : "none",
  } as CSSProperties;
  return <div className={`hero-sprite ${className ?? ""}`} style={style} role="img" aria-label={hero.name} />;
}
