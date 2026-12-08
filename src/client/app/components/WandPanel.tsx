import { RECHARGE_COST, wandOf, xpBalance } from "../../../shared/economy";
import type { HeroStatus } from "../../game/EventBus";
import { useHunts } from "../../services/hunts";

interface Props {
  status: HeroStatus | null;
  earnedXp: number;
  onRecharge: () => void;
  /** Phone: a single slim row under the game. */
  compact?: boolean;
  disabled?: boolean;
}

/** The hero's one wand: charge left, its power, and a paid recharge. Shrines refill it for free. */
export function WandPanel({ status, earnedXp, onRecharge, compact, disabled }: Props) {
  const { wallet, loggedIn } = useHunts();
  const wand = wandOf(wallet.wand);
  const charge = status?.charge ?? wand.charges;
  const max = status?.maxCharge ?? wand.charges;
  const balance = xpBalance(earnedXp, wallet);
  const low = charge <= Math.max(2, Math.floor(max * 0.2));
  const canPay = loggedIn && balance >= RECHARGE_COST && charge < max;
  const title = !loggedIn
    ? "Log in to Reddit to recharge with XP"
    : charge >= max
      ? "Your wand is full"
      : balance < RECHARGE_COST
        ? `Recharging costs ${RECHARGE_COST} XP — you have ${balance}`
        : `Refill your wand for ${RECHARGE_COST} XP`;

  return (
    <section className={`panel wand-panel ${compact ? "compact" : ""} ${charge === 0 ? "empty" : low ? "low" : ""}`} aria-label="Your wand">
      {!compact && <h2 className="panel-title">Your Wand</h2>}
      <div className="wand-row">
        <span className="wand-glyph" aria-hidden="true">
          ⚡
        </span>
        <div className="wand-info">
          <div className="wand-name">{wand.name}</div>
          <div className="wand-meta">
            {wand.power} damage a blast · <kbd>Space</kbd> blast · click monsters to strike
          </div>
        </div>
      </div>
      <div className="wand-charge" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={charge} aria-label="Wand charge">
        <div className="wand-charge-fill" style={{ width: `${(charge / Math.max(1, max)) * 100}%` }} />
        <span>
          {charge} / {max}
          <span className="wr-long"> charge</span>
        </span>
      </div>
      <button className="ghost-btn wand-recharge" onClick={onRecharge} disabled={disabled || !canPay} title={title}>
        ↻<span className="wr-long"> Recharge ·</span> {RECHARGE_COST}
        <span className="wr-long"> XP</span>
      </button>
      {!compact && (
        <p className="wand-tip">
          {charge === 0 ? "Drained! " : ""}Glowing blue <b>charging shrines</b> are hidden in the castle — press <kbd>E</kbd> at one to refill for
          free.
        </p>
      )}
    </section>
  );
}
