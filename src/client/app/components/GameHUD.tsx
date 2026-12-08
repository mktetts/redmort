import { useEffect, useState } from "react";
import type { GameEvents, HeroStatus } from "../../game/EventBus";
import { PLAYER_MAX_HP } from "../../../shared/economy";
import { formatDuration } from "../../game/systems/ScoringSystem";
import type { Dungeon, PieceSlot, RunState } from "../../types/game";
import type { Hunt, LogMessage, XpPopup } from "../useGameSession";
import { RelicPuzzle } from "./RelicPuzzle";
import { RelicSense } from "./RelicSense";

interface Props {
  dungeon: Dungeon;
  run: RunState;
  hunt: Hunt;
  next: PieceSlot | undefined;
  onOpenShards: () => void;
  /** A modal is open: hush the sense's clicks. */
  paused: boolean;
  focus: GameEvents["focus:changed"];
  message: LogMessage | undefined;
  popups: XpPopup[];
  status: HeroStatus | null;
  /** Phone layout: fewer chips, no objective banner. */
  compact?: boolean;
  /** Touch controls are shown: describe buttons instead of keys. */
  touch?: boolean;
}

function useElapsed(run: RunState): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (run.completedAt) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [run.completedAt]);
  return (run.completedAt ?? now) - run.startedAt;
}

/** Overlay drawn above the Phaser canvas. */
/** Bumps whenever health drops, to replay the red-edge pulse. */
function useHurtPulse(hp: number): number {
  const [state, setState] = useState({ hp, pulse: 0 });
  if (hp !== state.hp) setState({ hp, pulse: hp < state.hp ? state.pulse + 1 : state.pulse });
  return state.pulse;
}

export function GameHUD({ dungeon, run, hunt, next, onOpenShards, paused, focus, message, popups, status, compact, touch }: Props) {
  const elapsed = useElapsed(run);
  const hp = status?.hp ?? PLAYER_MAX_HP;
  const maxHp = status?.maxHp ?? PLAYER_MAX_HP;
  const hpPct = Math.max(0, Math.min(1, hp / maxHp));
  const hurt = useHurtPulse(hp);
  const total = dungeon.pieces.length;
  const objective = run.completedAt
    ? "The Relic is whole. Return to the lobby to forge your own or hunt others'."
    : run.found.length === 0
      ? `The Relic is shattered into ${total} shards. Follow the Relic sense, then blast the objects where it burns. Guards wake near each shard — click them to strike.`
      : next
        ? `Follow the sense to shard ${next.index + 1}. Blast every object where the waves run wild.`
        : "Every shard is found.";

  return (
    <div className={`hud ${compact ? "compact" : ""} ${touch ? "touch" : ""}`}>
      {hurt > 0 && <div key={hurt} className="hurt-edge" aria-hidden="true" />}
      <div
        className={`hud-health ${hpPct <= 0.3 ? "low" : ""}`}
        role="meter"
        aria-label="Health"
        aria-valuemin={0}
        aria-valuemax={maxHp}
        aria-valuenow={hp}
      >
        <span className="hud-health-heart" aria-hidden="true">
          ♥
        </span>
        <div className="hud-health-bar">
          <div className="hud-health-fill" style={{ width: `${hpPct * 100}%` }} />
          <span>
            {hp} / {maxHp}
          </span>
        </div>
        {status && (
          <span className={`hud-health-charge ${status.charge === 0 ? "empty" : ""}`} title="Wand charge">
            ⚡{status.charge}/{status.maxCharge}
          </span>
        )}
      </div>
      <div className="hud-top">
        <div className="hud-left">
          {!compact && (
            <div className="hud-chip objective">
              <span className="hud-label">Objective</span>
              {objective}
            </div>
          )}
          {!run.completedAt && <RelicSense paused={paused} compact={compact} />}
        </div>
        <div className="hud-stats">
          <div className="hud-chip">
            <span className="hud-label">Time</span>
            {formatDuration(elapsed)}
          </div>
          <button className="hud-chip hud-relic" onClick={onOpenShards} title="Open the Relic">
            <RelicPuzzle picture={hunt.picture} pieces={hunt.pieces} found={run.found} next={next?.index ?? null} plain />
            <span>
              <span className="hud-label">Shards</span>
              {run.found.length}/{total}
            </span>
          </button>
          {!compact && (
            <div className="hud-chip">
              <span className="hud-label">Run XP</span>
              {run.xpEarned}
            </div>
          )}
        </div>
      </div>

      <div className="xp-popups">
        {popups.map(p => (
          <div key={p.id} className="xp-popup">
            +{p.amount} XP <span>{p.label}</span>
          </div>
        ))}
      </div>

      <div className="hud-bottom">
        {focus && (
          <div className="focus-card">
            <div className="focus-name">{focus.name}</div>
            <div className="focus-desc">{focus.description}</div>
            <div className="focus-keys">
              {touch ? (
                <>
                  👁 inspect · ⚡ blast
                </>
              ) : (
                <>
                  <kbd>E</kbd> {focus.name.includes("Shrine") ? "recharge" : "inspect"} · <kbd>Space</kbd> blast
                </>
              )}
            </div>
          </div>
        )}
        {message && (
          <div key={message.id} className={`toast tone-${message.tone}`}>
            {message.text}
          </div>
        )}
      </div>
    </div>
  );
}
