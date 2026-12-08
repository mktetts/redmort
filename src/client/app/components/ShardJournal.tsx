import type { GameSession } from "../useGameSession";
import { RelicPuzzle } from "./RelicPuzzle";

/** Shard list: recovered, the one the sense is drawn to, and those still lost. */
export function ShardJournal({ session }: { session: GameSession }) {
  const { dungeon, run, hunt, next } = session;
  if (!dungeon || !run || !hunt) {
    return (
      <section className="panel journal">
        <p className="muted">Enter the castle to begin your hunt.</p>
      </section>
    );
  }
  return (
    <section className="panel journal" aria-label="Shard journal">
      <button className="journal-puzzle" onClick={session.openShards} title="Open the Relic">
        <RelicPuzzle picture={hunt.picture} pieces={hunt.pieces} found={run.found} next={next?.index ?? null} plain />
      </button>
      <ol className="clue-list">
        {dungeon.pieces.map(p => {
          const got = run.found.includes(p.index);
          const isNext = next?.index === p.index;
          return (
            <li key={p.index} className={`clue ${got ? "found" : isNext ? "hint" : "unknown"}`}>
              <div className="clue-title">
                Shard {p.index + 1}
                {got ? <span className="tag got">recovered</span> : isNext ? <span className="tag">sensed</span> : null}
              </div>
              <div className="clue-text">
                {got
                  ? "Bound to the Relic."
                  : isNext
                    ? "The nearest shard. Follow the sense — the waves quicken as you close in."
                    : "Lost somewhere in the castle…"}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
