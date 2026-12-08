import { useState } from "react";
import { shareRunComment, useHunts } from "../../services/hunts";
import { formatDuration } from "../../game/systems/ScoringSystem";

/**
 * Share a finished run on Reddit, as the player. A separate, clearly labelled choice: nothing is posted
 * unless the player presses the button, and nothing in the game depends on it.
 */
export function ShareRun({ relicId, timeMs, hero }: { relicId: string; timeMs: number; hero: string }) {
  const { loggedIn } = useHunts();
  const [message, setMessage] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "busy" } | { kind: "done"; reply: boolean } | { kind: "error"; text: string }>({
    kind: "idle",
  });
  if (!loggedIn) return null;
  if (state.kind === "done")
    return (
      <div className="share-run done" role="status">
        💬 Posted from your account {state.reply ? "under the pinned run thread" : "in the comments"}.
      </div>
    );
  const send = async () => {
    setState({ kind: "busy" });
    const r = await shareRunComment(relicId, timeMs, hero, message);
    setState(r.ok ? { kind: "done", reply: r.reply } : { kind: "error", text: r.message });
  };
  return (
    <div className="share-run">
      <div className="sr-head">
        <b>Share your run</b>
        <span className="muted">
          Posts a comment from your Reddit account: your time ({formatDuration(timeMs)}), hero and streak, no spoilers.
        </span>
      </div>
      <div className="sr-row">
        <input
          className="sr-input"
          value={message}
          maxLength={500}
          onChange={e => setMessage(e.target.value)}
          placeholder="Add a few words (optional)"
          aria-label="Optional message for your comment"
        />
        <button className="ghost-btn sr-btn" onClick={() => void send()} disabled={state.kind === "busy"}>
          {state.kind === "busy" ? "Posting…" : "💬 Share my run"}
        </button>
      </div>
      {state.kind === "error" && <p className="forge-error">{state.text}</p>}
    </div>
  );
}
