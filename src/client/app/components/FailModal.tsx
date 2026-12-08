import { useEffect, useRef } from "react";
import type { Fallen, Hunt } from "../useGameSession";

interface Props {
  fallen: Fallen;
  hunt: Hunt;
  onRetry: () => void;
  onLobby: () => void;
}

/** The hunter's health reached zero. */
export function FailModal({ fallen, hunt, onRetry, onLobby }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), []);
  const h = hunt.relic;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="fail-title">
      <div className="modal fail-modal">
        <div className="fail-skull" aria-hidden="true">
          ☠
        </div>
        <h2 id="fail-title">You have fallen</h2>
        <p className="muted">The castle's guardians overwhelmed you. The hunt is lost.</p>
        <ul className="fail-losses">
          {fallen.piecesLost > 0 && (
            <li>
              The {fallen.piecesLost} shard{fallen.piecesLost === 1 ? "" : "s"} you held scattered back into the castle.
            </li>
          )}
          {fallen.lostWager > 0 && (
            <li>
              Your <b>{fallen.lostWager} XP</b> wager now belongs to <b>u/{fallen.to}</b>, who hid this Relic.
            </li>
          )}
          {fallen.piecesLost === 0 && fallen.lostWager === 0 && <li>Nothing was lost but your pride.</li>}
        </ul>
        <div className="modal-actions">
          <button ref={btn} className="primary-btn" onClick={onRetry}>
            {h.kind === "player" && (h.bounty ?? 0) > 0 && !h.bountyClaimedBy ? `Try again (wager ${h.bounty} XP)` : "Try again"}
          </button>
          <button className="ghost-btn" onClick={onLobby}>
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
