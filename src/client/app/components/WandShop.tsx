import { useState } from "react";
import { WANDS, xpBalance } from "../../../shared/economy";
import { SHIELD_PRICE, SHIELDS_MAX } from "../../../shared/streak";
import { buy, useHunts } from "../../services/hunts";

/** Buy a stronger wand with XP. Wands are kept for good; each is stronger and holds more charge. */
export function WandShop({ earnedXp }: { earnedXp: number }) {
  const { wallet, loggedIn, streak } = useHunts();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const balance = xpBalance(earnedXp, wallet);

  const purchase = async (tier: number) => {
    setBusy(tier);
    setError(null);
    const res = await buy(tier < 0 ? { item: "shield" } : { item: "wand", tier });
    setBusy(null);
    if (!res.ok) setError(res.message);
  };

  const shieldsFull = streak.shields >= SHIELDS_MAX;
  return (
    <div className="wand-shop">
      <ul>
        <li className="ws-shield">
          <span className="ws-glyph" aria-hidden="true">
            🛡
          </span>
          <div className="ws-info">
            <div className="ws-name">Streak Shield</div>
            <div className="ws-stats">
              Held {streak.shields} / {SHIELDS_MAX}
            </div>
            <div className="ws-blurb">Miss a day and your daily streak survives. One shield covers one missed day.</div>
          </div>
          {shieldsFull ? (
            <span className="ws-tag">Full</span>
          ) : (
            <button
              className="primary-btn ws-buy"
              disabled={!loggedIn || busy !== null || balance < SHIELD_PRICE}
              title={!loggedIn ? "Log in to Reddit to buy" : balance < SHIELD_PRICE ? `You have ${balance} XP` : undefined}
              onClick={() => void purchase(-1)}
            >
              {busy === -1 ? "…" : `${SHIELD_PRICE} XP`}
            </button>
          )}
        </li>
        {WANDS.map(w => {
          const owned = w.tier <= wallet.wand;
          const equipped = w.tier === wallet.wand;
          return (
            <li key={w.tier} className={`${owned ? "owned" : ""} ${equipped ? "equipped" : ""}`}>
              <span className="ws-glyph" aria-hidden="true">
                {w.power <= 3 ? "⚡".repeat(w.power) : `⚡×${w.power}`}
              </span>
              <div className="ws-info">
                <div className="ws-name">{w.name}</div>
                <div className="ws-stats">
                  {w.power} damage · {w.charges} charges
                </div>
                <div className="ws-blurb">{w.blurb}</div>
              </div>
              {equipped ? (
                <span className="ws-tag">In hand</span>
              ) : owned ? (
                <span className="ws-tag">Owned</span>
              ) : (
                <button
                  className="primary-btn ws-buy"
                  disabled={!loggedIn || busy !== null || balance < w.price}
                  title={!loggedIn ? "Log in to Reddit to buy" : balance < w.price ? `You have ${balance} XP` : undefined}
                  onClick={() => void purchase(w.tier)}
                >
                  {busy === w.tier ? "…" : `${w.price} XP`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="forge-error">{error}</p>}
    </div>
  );
}
