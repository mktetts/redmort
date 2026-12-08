import { useEffect, useState } from "react";
import type { RelicDef } from "../../../shared/relic";
import { useRelicPicture } from "../../relic/useRelicPicture";
import { fetchRelic, refreshCommunity, useHunts } from "../../services/hunts";
import { RelicPuzzle } from "./RelicPuzzle";

/** The Relic this player hid today: its picture, name, and how many hunters have restored it. */
export function MyRelic({ id, count }: { id: string; count: number }) {
  const [def, setDef] = useState<RelicDef | null>(null);
  const [failed, setFailed] = useState(false);
  const { community } = useHunts();
  const art = useRelicPicture(def);

  useEffect(() => {
    let alive = true;
    fetchRelic(id)
      .then(h => alive && setDef(h))
      .catch(() => alive && setFailed(true));
    void refreshCommunity(); // for the solver count
    return () => {
      alive = false;
    };
  }, [id]);

  const solvers = community.entries.find(e => e.relic.id === id)?.solvers ?? 0;
  if (failed) return <p className="muted daily-note">✓ Your Relic is hidden today.</p>;
  return (
    <div className="my-hx" title="The Relic you hid today">
      <div className="my-hx-art">
        {art ? <RelicPuzzle picture={art.picture} pieces={art.pieces} found={art.pieces.map(p => p.index)} plain /> : <div className="daily-puzzle-wait" />}
      </div>
      <div className="my-hx-info">
        <span className="my-hx-kicker">{count > 1 ? `Your latest of ${count} hidden today` : "Hidden by you today"}</span>
        <span className="my-hx-title">{def?.title ?? "…"}</span>
        <span className="my-hx-solvers">
          {solvers === 0 ? "No hunter has restored it yet" : `${solvers} ${solvers === 1 ? "hunter has" : "hunters have"} restored it`}
        </span>
      </div>
    </div>
  );
}
