import { useState } from "react";
import type { GameSession } from "../useGameSession";
import { ShardJournal } from "./ShardJournal";
import { MessageLog } from "./MessageLog";
import { Minimap } from "./Minimap";
import { PlayerProfile } from "./PlayerProfile";
import { StatsPanel } from "./StatsPanel";

export type InfoTab = "map" | "clues" | "log" | "wizard";

const LABELS: Record<InfoTab, string> = { map: "Map", clues: "Shards", log: "Log", wizard: "Wizard" };

/**
 * Tabbed container so the info panels share one fixed-size area instead of stacking and scrolling the page.
 * All tabs stay mounted (inactive ones are hidden) so the minimap keeps its fog-of-war state.
 */
export function InfoTabs({ session, tabs, initial = "map" }: { session: GameSession; tabs: InfoTab[]; initial?: InfoTab }) {
  const s = session;
  const [active, setActive] = useState<InfoTab>(tabs.includes(initial) ? initial : tabs[0]!);

  return (
    <section className="panel info-tabs">
      <div className="tab-bar" role="tablist">
        {tabs.map(t => (
          <button key={t} role="tab" aria-selected={active === t} className={active === t ? "on" : ""} onClick={() => setActive(t)}>
            {LABELS[t]}
            {t === "clues" && s.dungeon && s.run && (
              <span className="tab-count">
                {s.run.found.length}/{s.dungeon.pieces.length}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="tab-body">
        {tabs.includes("map") && (
          <div className="tab-pane" hidden={active !== "map"}>
            <Minimap dungeon={s.dungeon} />
          </div>
        )}
        {tabs.includes("clues") && (
          <div className="tab-pane" hidden={active !== "clues"}>
            <ShardJournal session={s} />
          </div>
        )}
        {tabs.includes("log") && (
          <div className="tab-pane" hidden={active !== "log"}>
            <MessageLog messages={s.messages} />
          </div>
        )}
        {tabs.includes("wizard") && (
          <div className="tab-pane" hidden={active !== "wizard"}>
            <PlayerProfile profile={s.profile} levelUp={s.levelUp} onCycleAvatar={s.cycleAvatar} />
            <StatsPanel profile={s.profile} onReset={s.resetProgress} />
          </div>
        )}
      </div>
    </section>
  );
}
