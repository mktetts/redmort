/**
 * Expanded view: the full RedMort game (lobby, Phaser dungeon, HUD).
 * Progress is loaded from the subreddit's Redis before React renders, so the lobby opens on the player's real profile.
 */
import "@fontsource/creepster/latin-400.css";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/im-fell-english/latin-400.css";
import "@fontsource/im-fell-english/latin-400-italic.css";
import "./styles/global.css";
import "./styles/horror.css";
import "./styles/relic.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { hydrateFromServer } from "./services/profileStorage";

const root = createRoot(document.getElementById("root")!);
void hydrateFromServer().then(() =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
