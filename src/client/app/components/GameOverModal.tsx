import { useEffect, useRef } from "react";
import { formatDuration } from "../../game/systems/ScoringSystem";
import { MAX_HIDES_PER_DAY } from "../../../shared/relic";
import { useHunts } from "../../services/hunts";
import type { RunSummary } from "../../types/game";
import type { Hunt } from "../useGameSession";
import { RelicPuzzle } from "./RelicPuzzle";
import { StreakBanner } from "./Streak";
import { ShareRun } from "./ShareRun";

export type LobbyIntent = "forge" | "hunt" | null;

interface Props {
  summary: RunSummary;
  hunt: Hunt;
  onClose: () => void;
  onLobby: (intent: LobbyIntent) => void;
  /** The hero's name, for the shared comment. */
  heroName: string;
}

export function GameOverModal({ summary, hunt, onClose, onLobby, heroName }: Props) {
  const firstRef = useRef<HTMLButtonElement>(null);
  const hunts = useHunts();
  const h = hunt.relic;
  const canForge = hunts.hiddenToday.length < MAX_HIDES_PER_DAY;
  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const bonusTotal = summary.bonus.reduce((s, b) => s + b.xp, 0);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="victory-title">
      <div className="modal victory-modal">
        <div className="victory-relic">
          <RelicPuzzle picture={hunt.picture} pieces={hunt.pieces} found={hunt.pieces.map(p => p.index)} plain />
        </div>
        <h2 id="victory-title">Relic Restored</h2>
        <p className="muted">
          {h.kind === "daily"
            ? `Today's Relic ${h.emoji ?? ""} is whole again — its curse is broken.`
            : `You restored “${h.title}”, forged by u/${h.creator ?? "unknown"}.`}
        </p>
        {summary.leveledTo && <div className="levelup-banner">✦ You reached level {summary.leveledTo}! ✦</div>}

        <div className="summary-grid">
          <div>
            <span>{formatDuration(summary.timeMs)}</span>Time
          </div>
          <div>
            <span>
              {summary.piecesFound}/{summary.pieceCount}
            </span>
            Shards
          </div>
          <div>
            <span>{summary.failedCasts}</span>Wasted blasts
          </div>
          <div>
            <span>{summary.spellsCast}</span>Blasts
          </div>
        </div>

        {h.kind === "daily" && hunts.lastStreakGain?.streak.lastDay === h.day && <StreakBanner />}

        {h.kind === "player" && hunts.lastReward?.relicId === h.id && (
          <div className={`bounty-banner ${hunts.lastReward.bounty > 0 ? "won" : ""}`}>
            {hunts.lastReward.bounty > 0
              ? `✦ First to restore it! You win u/${hunts.lastReward.from}'s ${hunts.lastReward.bounty} XP bounty${hunts.lastReward.wagerBack ? ` and your ${hunts.lastReward.wagerBack} XP wager back` : ""}.`
              : hunts.lastReward.wagerBack
                ? `Someone claimed the bounty first. Your ${hunts.lastReward.wagerBack} XP wager is returned.`
                : "The bounty was already claimed — but the Relic is yours to keep."}
          </div>
        )}

        <ul className="bonus-list">
          {summary.bonus.map(b => (
            <li key={b.label}>
              <span>{b.label}</span>
              <b>+{b.xp} XP</b>
            </li>
          ))}
          <li className="bonus-total">
            <span>Completion rewards</span>
            <b>+{bonusTotal} XP</b>
          </li>
          <li className="bonus-total">
            <span>Total earned this hunt</span>
            <b>+{summary.totalRunXp} XP</b>
          </li>
        </ul>

        <ShareRun relicId={h.id} timeMs={summary.timeMs} hero={heroName} />

        <div className="modal-actions">
          {h.kind === "daily" && canForge && (
            <button ref={firstRef} className="primary-btn" onClick={() => onLobby("forge")}>
              ✎ Hide your own Relic
            </button>
          )}
          <button
            ref={h.kind === "daily" && canForge ? undefined : firstRef}
            className={h.kind === "daily" && canForge ? "ghost-btn" : "primary-btn"}
            onClick={() => onLobby("hunt")}
          >
            ☠ Hunt others' Relics
          </button>
          <button className="ghost-btn" onClick={() => onLobby(null)}>
            Return to Lobby
          </button>
          <button className="ghost-btn" onClick={onClose}>
            Keep exploring
          </button>
        </div>
      </div>
    </div>
  );
}
