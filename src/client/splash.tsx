/**
 * Inline view shown in the subreddit feed. Kept light (no Phaser): title, the viewer's standing,
 * the subreddit's top hunters, and a button that opens the full game in expanded mode.
 */
import "@fontsource/creepster/latin-400.css";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import "./styles/splash.css";

import { requestExpandedMode } from "@devvit/web/client";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { InitResponse } from "../shared/api";
import { levelInfo } from "./game/systems/ScoringSystem";
import { utcDay } from "../shared/relic";
import { streakStatus } from "../shared/streak";

function Splash() {
  const [data, setData] = useState<InitResponse | null>(null);
  useEffect(() => {
    fetch("/api/init")
      .then(r => (r.ok ? (r.json() as Promise<InitResponse>) : null))
      .then(setData)
      .catch(() => setData(null));
  }, []);

  const lvl = data ? levelInfo(data.profile.totalXp) : null;
  const streak = data?.streak ? streakStatus(data.streak, data.daily.day ?? utcDay(data.daily.createdAt)) : null;
  const streakLine =
    !data?.username || !streak
      ? null
      : streak.status === "done"
        ? `🔥 ${streak.days}-day streak · see you tomorrow`
        : streak.status === "at-risk"
          ? `🔥 ${streak.days}-day streak · restore today's Relic to keep it!`
          : streak.status === "shielded"
            ? `🛡 ${streak.days}-day streak · your shield holds it, for today`
            : "🔥 Restore today's Relic to start a streak";
  return (
    <main className="splash">
      <div className="splash-lightning" aria-hidden="true" />
      <h1 className="splash-title">RedMort</h1>
      <p className="splash-tag">A Relic hides in a cursed castle. Find it… if you dare.</p>

      {data?.username && lvl ? (
        <p className="splash-me">
          u/{data.username} · Level {lvl.level} {lvl.title} · {data.profile.totalXp} XP
          {data.myRank ? ` · #${data.myRank} in r/${data.subredditName}` : ""}
        </p>
      ) : (
        <p className="splash-me">Log in to save your progress and climb the leaderboard.</p>
      )}

      {streakLine && <p className={`splash-streak ${streak?.status ?? ""}`}>{streakLine}</p>}

      {data && data.leaderboard.length > 0 && (
        <ol className="splash-board" aria-label="Top hunters">
          {data.leaderboard.slice(0, 3).map(e => (
            <li key={e.username}>
              <span className="sb-rank">#{e.rank}</span>
              {data.snoo?.[e.username] ? (
                <img className="sb-snoo" src={data.snoo[e.username]} alt="" />
              ) : (
                <span className="sb-snoo sb-snoo-blank">{e.username.charAt(0).toUpperCase()}</span>
              )}
              u/{e.username} <span className="sb-xp">{e.totalXp} XP</span>
            </li>
          ))}
        </ol>
      )}

      <button className="splash-play" onClick={e => requestExpandedMode(e.nativeEvent, "game")}>
        Enter the castle
      </button>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Splash />
  </StrictMode>,
);
