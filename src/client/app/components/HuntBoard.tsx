import { useEffect } from "react";
import { pieceCount, type CommunityEntry, type RelicDef } from "../../../shared/relic";
import { refreshCommunity, useHunts } from "../../services/hunts";
import { Snoo } from "./Snoo";

interface Props {
  onHunt: (h: RelicDef) => void;
}

/** Other hunters' Relics — unlocked once today's has been restored. */
export function HuntBoard({ onHunt }: Props) {
  const { community, loggedIn } = useHunts();
  useEffect(() => void refreshCommunity(), []);

  if (!community.loaded) return <p className="muted">Searching the castle for cursed relics…</p>;
  if (!community.unlocked)
    return (
      <p className="muted">
        {loggedIn
          ? "Restore today's Relic first. Only those who have broken the daily curse may hunt the relics of other wizards."
          : "Log in to Reddit to hunt other players' Relics."}
      </p>
    );
  if (community.entries.length === 0)
    return <p className="muted">No hunter has forged a Relic yet. Be the first — press “Hide yours” in the lobby.</p>;

  return (
    <ul className="hunt-board">
      {community.entries.map(e => (
        <Entry key={e.relic.id} entry={e} onHunt={onHunt} />
      ))}
    </ul>
  );
}

function Entry({ entry, onHunt }: { entry: CommunityEntry; onHunt: (h: RelicDef) => void }) {
  const { relic: h, progress, solvers, mine } = entry;
  const total = pieceCount(h);
  const done = !!progress.completedAt;
  return (
    <li className={`hunt-entry ${done ? "done" : ""}`}>
      <div className="he-shards" aria-label={`${progress.found.length} of ${total} shards`}>
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={progress.found.includes(i) ? "got" : ""} />
        ))}
      </div>
      <div className="he-info">
        <div className="he-title">{h.title}</div>
        <div className="muted he-by">
          <Snoo user={h.creator} size={20} />
          u/{h.creator ?? "unknown"} · {solvers} {solvers === 1 ? "hunter has" : "hunters have"} restored it
        </div>
        <div className="he-stakes">
          {(h.bounty ?? 0) > 0 &&
            (h.bountyClaimedBy ? (
              <span className="he-claimed">Bounty claimed by u/{h.bountyClaimedBy}</span>
            ) : (
              <span className="he-bounty" title="Wager this much to enter. Win: the bounty plus your wager back. Fall: the hider keeps your wager.">
                ✦ {h.bounty} XP bounty · {h.bounty} XP wager
              </span>
            ))}
          <span className="he-guards">☠ {h.guards ?? 0} guards</span>
        </div>
      </div>
      {mine ? (
        <span className="tag">yours</span>
      ) : done ? (
        <span className="tag got">restored</span>
      ) : (
        <button className="primary-btn he-go" onClick={() => onHunt(h)}>
          {progress.found.length ? "Resume" : "Hunt"}
        </button>
      )}
    </li>
  );
}
