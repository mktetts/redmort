import { useCallback, useEffect, useState } from "react";
import type { RelicDef } from "../../shared/relic";
import type { LobbyIntent } from "./components/GameOverModal";
import { Dashboard } from "./components/Dashboard";
import { HomeScreen } from "./screens/HomeScreen";
import { LoadingScreen } from "./screens/LoadingScreen";
import { useGameSession } from "./useGameSession";
import { loadPhaser } from "../game/loadPhaser";

type Screen = "home" | "loading" | "game";

export function App() {
  const session = useGameSession();
  const { startHunt } = session;
  const [screen, setScreen] = useState<Screen>("home");
  const [intent, setIntent] = useState<LobbyIntent>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const start = useCallback(
    (h: RelicDef) => {
      void loadPhaser();
      setStartError(null);
      startHunt(h)
        .then(() => setScreen("loading"))
        .catch(err => {
          console.error("RedMort: could not start the hunt", err);
          setStartError(err instanceof Error && err.message ? err.message : "That Relic could not be summoned. Try again.");
        });
    },
    [startHunt],
  );
  const toGame = useCallback(() => setScreen("game"), []);

  // Warm the Phaser chunk while the player is still in the lobby.
  useEffect(() => {
    const t = setTimeout(() => void loadPhaser(), 1500);
    return () => clearTimeout(t);
  }, []);
  const toHome = useCallback((next: LobbyIntent = null) => {
    setIntent(next);
    setScreen("home");
  }, []);

  useEffect(() => {
    // Drop focus from mouse-clicked buttons so Space/E reach the game instead of re-clicking them.
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest?.("button");
      if (btn && e.detail > 0) btn.blur();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (screen === "home")
    return (
      <>
        <HomeScreen key={intent ?? "lobby"} session={session} onStart={start} intent={intent} />
        {startError && (
          <div className="toast-error" role="alert" onClick={() => setStartError(null)}>
            {startError}
          </div>
        )}
      </>
    );
  if (screen === "loading") {
    const h = session.hunt?.relic;
    const label = h ? (h.kind === "daily" ? `Daily Relic ${h.emoji ?? ""}` : `“${h.title}” by u/${h.creator ?? "?"}`) : null;
    return <LoadingScreen avatar={session.profile.avatar} label={label} onDone={toGame} />;
  }
  return <Dashboard session={session} onExit={toHome} />;
}
