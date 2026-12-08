import { useId, type CSSProperties } from "react";
import { PICTURE_SIZE } from "../../../shared/relic";
import type { Piece } from "../../relic/slice";

interface Props {
  picture: string;
  pieces: Piece[];
  found: readonly number[];
  /** Plays the fly-in animation for this piece. */
  justFound?: number | null;
  /** Pulses this empty slot: the piece to look for next. */
  next?: number | null;
  /** Hide slot numbers (small previews). */
  plain?: boolean;
  className?: string;
}

/** The sliced Relic: found pieces show their part of the picture; missing ones are dark, numbered slots. */
export function RelicPuzzle({ picture, pieces, found, justFound = null, next = null, plain, className = "" }: Props) {
  const uid = useId().replace(/:/g, "");
  const whole = pieces.length > 0 && pieces.every(p => found.includes(p.index));
  const pad = 6;
  return (
    <svg
      className={`hx-puzzle ${whole ? "whole" : ""} ${className}`}
      viewBox={`${-pad} ${-pad} ${PICTURE_SIZE + pad * 2} ${PICTURE_SIZE + pad * 2}`}
      role="img"
      aria-label={whole ? "The restored Relic" : `Relic: ${found.length} of ${pieces.length} shards recovered`}
    >
      <defs>
        {pieces.map(p => (
          <clipPath key={p.index} id={`${uid}-c${p.index}`}>
            <path d={p.path} />
          </clipPath>
        ))}
        <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect className="hx-board" x={-pad} y={-pad} width={PICTURE_SIZE + pad * 2} height={PICTURE_SIZE + pad * 2} rx="10" />

      {/* Empty slots underneath, so a found piece covers its slot exactly. */}
      {pieces
        .filter(p => !found.includes(p.index))
        .map(p => (
          <g key={`slot-${p.index}`} className={`hx-slot ${next === p.index ? "next" : ""}`}>
            <path d={p.path} />
            {!plain && (
              <text x={p.x + p.w / 2} y={p.y + p.h / 2} dominantBaseline="central" textAnchor="middle">
                {next === p.index ? "?" : p.index + 1}
              </text>
            )}
          </g>
        ))}

      {pieces
        .filter(p => found.includes(p.index))
        .map(p => {
          // Fly in from below the board (where the hero stands), a little rotated.
          const style = {
            "--from-x": `${(PICTURE_SIZE / 2 - (p.x + p.w / 2)) * 0.6}px`,
            "--from-y": `${PICTURE_SIZE - p.y + 60}px`,
            "--from-r": `${p.index % 2 ? 28 : -28}deg`,
          } as CSSProperties;
          return (
            <g key={`piece-${p.index}`} className={`hx-piece ${justFound === p.index ? "arrive" : ""}`} style={style}>
              <image href={picture} width={PICTURE_SIZE} height={PICTURE_SIZE} clipPath={`url(#${uid}-c${p.index})`} />
              <path className="hx-edge" d={p.path} />
            </g>
          );
        })}

      {whole && <image className="hx-whole-glow" href={picture} width={PICTURE_SIZE} height={PICTURE_SIZE} filter={`url(#${uid}-glow)`} />}
    </svg>
  );
}
