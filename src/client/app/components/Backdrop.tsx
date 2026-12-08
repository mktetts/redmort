import type { CSSProperties } from "react";

// Deterministic drifting ash.
const EMBERS = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 0.73) % 9,
  duration: 7 + ((i * 1.3) % 6),
  size: 2 + (i % 3),
}));

// Bats crossing the sky: [top %, size px, duration s, delay s].
const BATS = [
  [14, 26, 16, 0],
  [22, 18, 21, 5],
  [9, 14, 25, 11],
  [30, 22, 19, 8],
  [18, 12, 28, 15],
] as const;

const BAT_PATH =
  "M0 7 C3 2 7 1 9 5 C10 3 11 3 12 4 L13 2 L14 4 C15 3 16 3 17 5 C19 1 23 2 26 7 C23 6 21 7 20 10 C18 8 16 8 15 10 C14 9 12 9 11 10 C10 8 8 8 6 10 C5 7 3 6 0 7 Z";

/**
 * The haunted graveyard painting (wide or tall, by screen shape) with live layers on top:
 * lightning, bats, red fog, drifting ash and a vignette. Used behind the lobby and the play screen.
 */
export function Backdrop({ aura, className = "" }: { aura: string; className?: string }) {
  return (
    <div className={`lobby-bg ${className}`} style={{ "--aura": aura } as CSSProperties}>
      <div className="lightning" />
      <div className="bats" aria-hidden="true">
        {BATS.map(([top, size, dur, delay], i) => (
          <svg
            key={i}
            className="bat"
            viewBox="0 0 26 11"
            style={{
              top: `${top}%`,
              width: size,
              animationDuration: `${dur}s`,
              animationDelay: `${delay}s`,
            }}
          >
            <path d={BAT_PATH} />
          </svg>
        ))}
      </div>
      <div className="fog f1" />
      <div className="fog f2" />
      <div className="embers">
        {EMBERS.map((e, i) => (
          <span
            key={i}
            style={{
              left: `${e.left}%`,
              width: e.size,
              height: e.size,
              animationDelay: `${e.delay}s`,
              animationDuration: `${e.duration}s`,
            }}
          />
        ))}
      </div>
      <div className="lobby-vignette" />
    </div>
  );
}
