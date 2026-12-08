import { useState } from "react";
import { utcDay } from "../../../shared/relic";
import { streakBonus, streakStatus } from "../../../shared/streak";
import { setFlair, useHunts } from "../../services/hunts";

/** The viewer's streak right now (as shown to them), and today's bonus if they restore the daily Relic. */
function useStreak() {
  const { streak } = useHunts();
  const [today] = useState(() => utcDay(Date.now()));
  const { status, days } = streakStatus(streak, today);
  const nextDays = status === "done" ? days : status === "none" ? 1 : days + 1;
  return { streak, status, days, nextBonus: streakBonus(nextDays) };
}

/** 🔥 N next to the player's level. Pulses when the streak ends unless today's Relic is restored. */
export function StreakBadge({ className = "" }: { className?: string }) {
  const { status, days, streak } = useStreak();
  if (status === "none") return null;
  const title =
    status === "done"
      ? `${days}-day streak · best ${streak.best}. Come back tomorrow to keep it.`
      : status === "at-risk"
        ? `${days}-day streak: restore today's Relic to keep it!`
        : `${days}-day streak, saved by your Streak Shield if you restore today's Relic.`;
  return (
    <span className={`streak-badge ${status} ${className}`} title={title}>
      {status === "shielded" ? "🛡" : "🔥"}
      {days}
    </span>
  );
}

/** One line under today's Relic: what restoring it does for the streak. */
export function StreakHint() {
  const { status, days, nextBonus } = useStreak();
  if (status === "done") return null;
  return (
    <li className={`streak-hint ${status}`}>
      {status === "none"
        ? `🔥 Restore it to start a daily streak (+${nextBonus} XP)`
        : status === "shielded"
          ? `🛡 Your shield holds your ${days}-day streak, restore it today (+${nextBonus} XP)`
          : `🔥 Keep your ${days}-day streak alive (+${nextBonus} XP)`}
    </li>
  );
}

/** Wear your RedMort rank as subreddit flair: an explicit opt-in, off by default. */
export function FlairToggle({ compact = false }: { compact?: boolean }) {
  const { flair, loggedIn } = useHunts();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    const r = await setFlair(!flair);
    setBusy(false);
    setNote(r.ok ? (r.text ? `Now wearing “${r.text}”` : "Flair removed") : r.message);
  };
  return (
    <div className={`flair-toggle ${compact ? "compact" : ""}`}>
      <button
        className={`ghost-btn ${flair ? "on" : ""}`}
        onClick={() => void toggle()}
        disabled={busy || !loggedIn}
        aria-pressed={flair}
        title={loggedIn ? "Show your RedMort rank, level and streak next to your name in this subreddit" : "Log in to Reddit to wear flair"}
      >
        🏷<span className="menu-label">{busy ? " …" : flair ? " Rank flair: on" : " Wear rank flair"}</span>
      </button>
      {note && !compact && <p className="muted flair-note">{note}</p>}
    </div>
  );
}

/** Victory: the streak grew. Shown once, right after today's Relic is restored. */
export function StreakBanner() {
  const { lastStreakGain, flair } = useHunts();
  if (!lastStreakGain) return null;
  const { streak, bonus, shieldsUsed } = lastStreakGain;
  return (
    <div className="streak-banner">
      <div className="sb-flame" aria-hidden="true">
        🔥
      </div>
      <div className="sb-text">
        <b>{streak.current === 1 ? "Streak started!" : `${streak.current}-day streak!`}</b>
        <span>
          +{bonus} XP streak bonus
          {shieldsUsed ? ` · ${shieldsUsed} shield${shieldsUsed > 1 ? "s" : ""} saved it` : ""}
          {streak.current >= streak.best && streak.current > 1 ? " · your best yet" : ""}
        </span>
      </div>
      {!flair && <FlairToggle compact />}
    </div>
  );
}
