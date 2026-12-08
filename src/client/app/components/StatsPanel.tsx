import { useState } from "react";
import { ConfirmDialog } from "./ConfirmDialog";
import { formatDuration } from "../../game/systems/ScoringSystem";
import type { PlayerProfile } from "../../types/game";

export function StatsPanel({ profile, onReset }: { profile: PlayerProfile; onReset: () => void }) {
  const [asking, setAsking] = useState(false);
  const stats: [string, string | number][] = [
    ["Dungeons cleared", profile.dungeonsCompleted],
    ["Dungeons entered", profile.dungeonsStarted],
    ["Relics restored", profile.collection.length],
    ["Shards recovered", profile.cluesFound],
    ["Puzzles solved", profile.puzzlesSolved],
    ["Wand blasts", profile.spellsCast],
    ["Fastest clear", profile.bestTimeMs === null ? "—" : formatDuration(profile.bestTimeMs)],
  ];
  return (
    <section className="panel stats" aria-label="Game statistics">
      <h2 className="panel-title">Chronicle</h2>
      <dl className="stat-list">
        {stats.map(([label, value]) => (
          <div key={label} className="stat-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button className="ghost-btn danger" onClick={() => setAsking(true)}>
        Reset progress
      </button>
      {asking && (
        <ConfirmDialog
          title="Erase your progress?"
          message="Your XP, chronicle and Relic vault will be wiped from this subreddit. This cannot be undone."
          confirmLabel="Erase everything"
          onConfirm={() => {
            setAsking(false);
            onReset();
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </section>
  );
}
