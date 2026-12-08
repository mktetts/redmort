import { displayName, useRedditSession } from "../useRedditSession";
import { OBJECTS } from "../../data/objects";
import { formatDuration, levelInfo } from "../../game/systems/ScoringSystem";
import type { PlayerProfile as Profile } from "../../types/game";
import { Avatar } from "./Avatar";

interface Props {
  profile: Profile;
  levelUp: number | null;
  onCycleAvatar: () => void;
}

const COLLECTION_SLOTS = 7;

export function PlayerProfile({ profile, levelUp, onCycleAvatar }: Props) {
  const lvl = levelInfo(profile.totalXp);
  const reddit = useRedditSession();
  const collected = profile.collection.length;

  return (
    <section className={`panel profile ${levelUp ? "level-up" : ""}`} aria-label="Wizard profile">
      <div className="profile-head">
        <button className="avatar-btn" onClick={() => onCycleAvatar()} title="Change hero (applies to your next dungeon)">
          <Avatar variant={profile.avatar} />
          <span className="level-badge">{lvl.level}</span>
        </button>
        <div className="profile-id">
          <div className="name-btn reddit-name" title="Your Reddit username">
            {displayName(profile.username, !!reddit.username)}
          </div>
          <div className="wizard-title">{lvl.title}</div>
        </div>
      </div>

      <div className="xp-block">
        <div className="xp-row">
          <span>Level {lvl.level}</span>
          <span>
            {lvl.xpIntoLevel} / {lvl.xpForNext} XP
          </span>
        </div>
        <div className="xp-bar">
          <div className="xp-fill" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
        </div>
        <div className="xp-total">{profile.totalXp.toLocaleString()} total XP</div>
      </div>

      <div className="collection">
        <div className="panel-subtitle">
          Relic Collection <span className="count">{collected}</span>
        </div>
        <div className="relic-slots">
          {Array.from({ length: COLLECTION_SLOTS }, (_, i) => {
            const relic = profile.collection[i];
            return (
              <div
                key={i}
                className={`relic-slot ${relic ? "filled" : ""}`}
                title={
                  relic
                    ? `Dungeon #${relic.seed} — hidden in ${OBJECTS[relic.vesselKind].article} ${OBJECTS[relic.vesselKind].label.toLowerCase()} (${formatDuration(relic.timeMs)})`
                    : "Undiscovered"
                }
              >
                {relic ? "◉" : "?"}
              </div>
            );
          })}
        </div>
        {collected > COLLECTION_SLOTS && <div className="relic-more">+{collected - COLLECTION_SLOTS} more restored</div>}
      </div>
    </section>
  );
}
