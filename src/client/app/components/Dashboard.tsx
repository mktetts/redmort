import { lazy, Suspense, useState } from "react";
import { loadPhaser } from "../../game/loadPhaser";
import type { GameSession } from "../useGameSession";
import { useViewport } from "../useViewport";
import { useHunts } from "../../services/hunts";
import { GameHUD } from "./GameHUD";
import { ConfirmDialog } from "./ConfirmDialog";
import { GameOverModal, type LobbyIntent } from "./GameOverModal";
import { RelicModal } from "./RelicModal";
import { InfoTabs } from "./InfoTabs";
import { Backdrop } from "./Backdrop";
import { heroFor } from "../../data/heroes";
import { Logo } from "./Logo";
import { PlayerProfile } from "./PlayerProfile";
import { FailModal } from "./FailModal";
import { WandPanel } from "./WandPanel";
import { StatsPanel } from "./StatsPanel";
import { TouchControls } from "./TouchControls";

/**
 * In-game screen. Always exactly fills the viewport (no page scroll) and rearranges itself:
 *  desktop        – profile | game | spellbook + tabs
 *  tablet (land)  – game | spellbook + tabs
 *  tablet (port)  – game over a spellbook + tabs strip
 *  phone (port)   – game over a spell bar; info in a slide-up sheet
 *  phone (land)   – game beside a spell rail; info in a slide-in sheet
 * The game frame keeps the same position in the tree so Phaser is never remounted on rotate/resize.
 */
// Phaser (~1.2 MB) is its own chunk, fetched when the lobby is idle or on first entry to a dungeon.
const PhaserGame = lazy(() => loadPhaser().then(m => ({ default: m.PhaserGame })));

export function Dashboard({ session, onExit }: { session: GameSession; onExit: (intent?: LobbyIntent) => void }) {
  const s = session;
  const vp = useViewport();
  const { wallet } = useHunts();
  const [sheetOpen, setSheetOpen] = useState(false);
  const playing = !!s.dungeon && !!s.run && !!s.hunt;

  const variant =
    vp.device === "desktop"
      ? "desktop"
      : vp.device === "tablet"
        ? vp.landscape
          ? "tablet-land"
          : "tablet-port"
        : vp.landscape
          ? "phone-land"
          : "phone-port";
  const phone = vp.device === "mobile";
  const showTouch = phone || vp.touch;

  const [confirm, setConfirm] = useState(false);
  const midRun = !!s.run && !s.run.completedAt;
  const leave = () => (midRun ? setConfirm(true) : onExit());
  const h = s.hunt?.relic;

  return (
    <div className={`game-screen gs-${variant}`}>
      <Backdrop aura={heroFor(s.profile.avatar).aura} className="gs-backdrop" />
      <header className="gs-top">
        <button className="ghost-btn back-btn" onClick={leave} aria-label="Back to lobby">
          ◀{!phone && " Lobby"}
        </button>
        <div className="gs-brand">
          <Logo size={phone ? 28 : 36} />
          <div>
            <h1>RedMort</h1>
            {h && <p>{h.kind === "daily" ? `Daily Relic · ${h.day ?? ""}` : `“${h.title}” by u/${h.creator ?? "?"}`}</p>}
          </div>
        </div>
        {phone && (
          <button className="ghost-btn" onClick={() => setSheetOpen(o => !o)} aria-expanded={sheetOpen}>
            ☰ Info
          </button>
        )}
        <button className="primary-btn gs-new" onClick={s.openShards} disabled={!playing}>
          <span className="sparkle">◈</span>
          {phone ? ` ${s.run?.found.length ?? 0}/${s.dungeon?.pieces.length ?? 6}` : " Relic"}
        </button>
      </header>

      <div className="gs-body">
        {variant === "desktop" ? (
          <aside className="gs-left">
            <PlayerProfile profile={s.profile} levelUp={s.levelUp} onCycleAvatar={s.cycleAvatar} />
            <StatsPanel profile={s.profile} onReset={s.resetProgress} />
          </aside>
        ) : null}

        <section className="gs-center">
          <div className="game-frame">
            <Suspense fallback={null}>
              <PhaserGame wand={wallet.wand} avatar={s.profile.avatar} />
            </Suspense>
            <div className="vignette" />
            {playing ? (
              <GameHUD
                dungeon={s.dungeon!}
                run={s.run!}
                hunt={s.hunt!}
                next={s.next}
                onOpenShards={s.openShards}
                paused={!!s.shardView || !!s.summary || !!s.fallen || confirm}
                focus={s.focus}
                message={s.messages[0]}
                popups={s.popups}
                status={s.status}
                compact={phone}
                touch={showTouch}
              />
            ) : (
              <div className="intro">
                <div className="intro-card">
                  <div className="intro-rune">✦</div>
                  <h2>Conjuring the castle…</h2>
                </div>
              </div>
            )}
            {playing && showTouch && <TouchControls />}
          </div>
          {!showTouch && (
            <div className="controls-bar">
              <span>
                <kbd>WASD</kbd>/<kbd>↑↓←→</kbd> move
              </span>
              <span>
                <kbd>Space</kbd> blast
              </span>
              <span>
                <kbd>Click</kbd> strike monster
              </span>
              <span>
                <kbd>E</kbd> inspect / use shrine
              </span>
            </div>
          )}
        </section>

        {phone ? (
          <WandPanel status={s.status} earnedXp={s.profile.totalXp} onRecharge={s.recharge} compact disabled={!playing} />
        ) : (
          <aside className="gs-right">
            <WandPanel status={s.status} earnedXp={s.profile.totalXp} onRecharge={s.recharge} disabled={!playing} />
            <InfoTabs
              session={s}
              tabs={variant === "desktop" ? ["map", "clues", "log"] : ["map", "clues", "log", "wizard"]}
            />
          </aside>
        )}
      </div>

      {phone && (
        <div className={`gs-sheet ${sheetOpen ? "open" : ""}`} aria-hidden={!sheetOpen}>
          <div className="gs-sheet-head">
            <span>Journal</span>
            <button className="drawer-close" onClick={() => setSheetOpen(false)} aria-label="Close">
              ✕
            </button>
          </div>
          <InfoTabs session={s} tabs={["map", "clues", "log", "wizard"]} />
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title="Flee to the lobby?"
          message="The shards you've found are kept — you can return to this castle and carry on the hunt."
          confirmLabel="Flee"
          onConfirm={() => {
            setConfirm(false);
            onExit();
          }}
          onCancel={() => setConfirm(false)}
        />
      )}

      {s.shardView && s.hunt && s.dungeon && s.run && (
        <RelicModal hunt={s.hunt} dungeon={s.dungeon} run={s.run} justFound={s.shardView.justFound} onClose={s.closeShards} />
      )}

      {s.fallen && s.hunt && (
        <FailModal
          fallen={s.fallen}
          hunt={s.hunt}
          onRetry={() => void s.startHunt(s.hunt!.relic).catch((e: Error) => s.log(e.message, "warn"))}
          onLobby={() => onExit()}
        />
      )}

      {s.summary && !s.shardView && s.hunt && (
        <GameOverModal
          summary={s.summary}
          hunt={s.hunt}
          heroName={heroFor(s.profile.avatar).name}
          onClose={s.closeSummary}
          onLobby={intent => {
            s.closeSummary();
            onExit(intent);
          }}
        />
      )}
    </div>
  );
}
