import { useEffect, useRef } from "react";
import type { Hunt } from "../useGameSession";
import type { Dungeon, RunState } from "../../types/game";
import { RelicPuzzle } from "./RelicPuzzle";

interface Props {
  hunt: Hunt;
  dungeon: Dungeon;
  run: RunState;
  justFound: number | null;
  onClose: () => void;
}

/** Shows the sliced Relic filling in: what's been recovered, and which shard to seek next. */
export function RelicModal({ hunt, dungeon, run, justFound, onClose }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  const total = dungeon.pieces.length;
  const have = run.found.length;
  const whole = have === total;
  const next = dungeon.pieces.find(p => !run.found.includes(p.index));
  const h = hunt.relic;

  useEffect(() => {
    btn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop hx-backdrop" role="dialog" aria-modal="true" aria-labelledby="hx-title">
      <div className={`modal hx-modal ${whole ? "whole" : ""}`}>
        <div className="hx-kicker">{h.kind === "daily" ? `Daily Relic · ${h.day ?? ""}` : `Forged by u/${h.creator ?? "unknown"}`}</div>
        <h2 id="hx-title">
          {whole ? "The Relic is whole!" : justFound !== null ? `Shard ${justFound + 1} recovered` : h.kind === "daily" ? "Today's Relic" : h.title}
        </h2>

        <div className="hx-stage">
          <RelicPuzzle picture={hunt.picture} pieces={hunt.pieces} found={run.found} justFound={justFound} next={next?.index ?? null} />
        </div>

        <div className="hx-progress" aria-label={`${have} of ${total} shards`}>
          {dungeon.pieces.map(p => (
            <span
              key={p.index}
              className={`hx-pip ${run.found.includes(p.index) ? "got" : ""} ${p.index === justFound ? "new" : ""} ${p.index === next?.index ? "next" : ""}`}
            />
          ))}
          <b>
            {have} / {total}
          </b>
        </div>

        {whole ? (
          <p className="hx-next done">
            {h.emoji ? (
              <>
                The shards fuse into <span className="hx-emoji">{h.emoji}</span> and the dark magic is broken.
              </>
            ) : (
              <>“{h.title}” is restored and its curse is broken.</>
            )}
          </p>
        ) : next ? (
          <p className="hx-next">
            <span className="hx-next-tag">Next</span>
            Your sense is drawn to <b>shard {next.index + 1}</b>. Follow the waves — they quicken as you near it.
          </p>
        ) : null}

        <div className="modal-actions">
          <button ref={btn} className="primary-btn" onClick={onClose}>
            {whole ? "Claim your reward" : "Back to the hunt"}
          </button>
        </div>
      </div>
    </div>
  );
}
