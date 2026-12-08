import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { MAX_HIDES_PER_DAY, pieceCount, type RelicDef } from "../../../shared/relic";
import { HEROES, heroFor } from "../../data/heroes";
import { xpBalance } from "../../../shared/economy";
import { WandShop } from "../components/WandShop";
import { formatDuration, levelInfo } from "../../game/systems/ScoringSystem";
import { Avatar } from "../components/Avatar";
import { DrawRelicModal } from "../components/DrawRelicModal";
import type { LobbyIntent } from "../components/GameOverModal";
import { RelicPuzzle } from "../components/RelicPuzzle";
import { HuntBoard } from "../components/HuntBoard";
import { MyRelic } from "../components/MyRelic";
import { useRelicPicture } from "../../relic/useRelicPicture";
import { getHunts, progressOf, useHunts } from "../../services/hunts";
import { HeroSprite } from "../components/HeroSprite";
import { Backdrop } from "../components/Backdrop";
import { FlairToggle, StreakBadge, StreakHint } from "../components/Streak";
import { Snoo } from "../components/Snoo";
import { Logo } from "../components/Logo";
import { StatsPanel } from "../components/StatsPanel";
import type { GameSession } from "../useGameSession";
import { displayName, useRedditSession } from "../useRedditSession";
import { useViewport } from "../useViewport";
import { hydrateFromServer, refreshLeaderboard } from "../../services/profileStorage";

type DrawerId = "heroes" | "shop" | "vault" | "chronicle" | "ranks" | "howto" | "hunts";

const MENU: { id: DrawerId; icon: string; label: string }[] = [
  { id: "heroes", icon: "⚔", label: "Heroes" },
  { id: "shop", icon: "⚡", label: "Wand Shop" },
  { id: "vault", icon: "⚱", label: "Vault" },
  { id: "chronicle", icon: "⌛", label: "Chronicle" },
  { id: "hunts", icon: "⚰", label: "Hunt Others" },
  { id: "ranks", icon: "☠", label: "Ranks" },
];

const TIPS = [
  "One wand, one blast: Space breaks objects. Stubborn ones that hide shards take several hits.",
  "Watch the Relic sense: the waves quicken and the clicks speed up as you near a shard.",
  "Hex spikes wound you. One blast breaks the rune.",
  "Guards wake as you near a shard. Click them to strike — they grow deadlier with every shard you hold.",
  "Wand drained? Find a glowing blue charging shrine, or pay XP to recharge.",
  "Restore today's Relic to unlock drawing your own — and hunting other players'.",
  "Leave mid-hunt and your shards are kept. The castle waits for your return.",
  "Hunting a player's Relic costs a wager. Fall, and the hider keeps it.",
  "Buy stronger wands in the Wand Shop: more damage, more charge.",
  "Restore the daily Relic every day: your 🔥 streak pays more bonus XP each day.",
  "Wear your rank as subreddit flair: open the menu and turn on rank flair.",
];

interface Props {
  session: GameSession;
  onStart: (h: RelicDef) => void;
  /** Opened from the victory screen: go straight to forging or to other players' Relics. */
  intent?: LobbyIntent;
}

export function HomeScreen({ session, onStart, intent = null }: Props) {
  const { profile } = session;
  const [drawer, setDrawer] = useState<DrawerId | null>(intent === "hunt" ? "hunts" : null);
  const [forging, setForging] = useState(intent === "forge");
  const [forgedNote, setForgedNote] = useState(false);
  const [forgeBlocked, setForgeBlocked] = useState<string | null>(null);
  const [checkingLogin, setCheckingLogin] = useState(false);
  const hunts = useHunts();
  const daily = hunts.daily;
  const dailyProgress = progressOf(daily);
  const dailyDone = !!dailyProgress.completedAt;
  const dailyArt = useRelicPicture(daily);
  const [tip, setTip] = useState(0);
  const [rankBy, setRankBy] = useState<"xp" | "streak" | "today">("xp");
  const lvl = levelInfo(profile.totalXp);
  const hero = heroFor(profile.avatar);
  const vp = useViewport();
  const reddit = useRedditSession();
  useEffect(() => {
    if (drawer === "ranks") void refreshLeaderboard();
  }, [drawer]);
  // wide: desktop & landscape tablets · tall: portrait tablets · phone: portrait phones · short: landscape phones
  const variant = vp.device === "mobile" ? (vp.landscape ? "short" : "phone") : vp.landscape || vp.device === "desktop" ? "wide" : "tall";
  // Hero art is 16x28 px; size it to the space the stage gets in each layout.
  const stageH =
    variant === "short"
      ? vp.h * 0.55
      : variant === "phone"
        ? vp.h * (dailyDone ? 0.4 : 0.3)
        : vp.h * (dailyDone ? 0.42 : variant === "tall" ? 0.26 : 0.36);
  // Landscape phones: the hero shares the middle column (40% of the width) with its two arrows.
  const stageW = variant === "short" ? vp.w * 0.4 - 100 : vp.w * 0.4;
  const heroScale = Math.max(3, Math.min(10, Math.floor(Math.min(stageH / 28, stageW / 16))));

  useEffect(() => {
    const id = setInterval(() => setTip(t => (t + 1) % TIPS.length), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || forging) return;
      if (e.key === "Escape") {
        setDrawer(null);
      }
      if (!drawer && e.key === "Enter") start();
      if (!drawer && (e.key === "ArrowLeft" || e.key === "ArrowRight")) session.cycleAvatar(e.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Open the drawing canvas. Guests can't save a Relic, so first re-check the Reddit login with the server. */
  async function openForge() {
    setForgeBlocked(null);
    if (!getHunts().loggedIn) {
      setCheckingLogin(true);
      await hydrateFromServer();
      setCheckingLogin(false);
      if (!getHunts().loggedIn) {
        setForgeBlocked("Your Reddit login didn't reach the castle, so a Relic can't be saved. Reload the post and try again.");
        return;
      }
    }
    setForging(true);
  }

  /** Hunt today's Relic; once it's restored, START leads to other players' Relics. */
  function start() {
    if (dailyDone) setDrawer("hunts");
    else onStart(daily);
  }

  return (
    <div className={`lobby lobby--${variant} ${dailyDone ? "lobby--done" : ""}`}>
      <Backdrop aura={hero.aura} />

      {/* Top-left: player card */}
      <div className="lobby-profile">
        <Avatar variant={profile.avatar} size={variant === "phone" ? 46 : 64} />
        <div className="lp-info">
          <div className="lp-name" title="Your Reddit username — your progress is saved to it">
            {reddit.username && <Snoo user={reddit.username} size={variant === "phone" ? 18 : 22} className="lp-snoo" />}
            {displayName(profile.username, !!reddit.username)}
          </div>
          <div className="lp-level">
            <span className="lp-badge">LV {lvl.level}</span>
            <span className="lp-title">{lvl.title}</span>
            <StreakBadge className="in-level" />
          </div>
          <div className="lp-xp">
            <div className="lp-xp-fill" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
          </div>
          <div className="lp-xp-text">
            {lvl.xpIntoLevel} / {lvl.xpForNext} XP
            <StreakBadge />
          </div>
        </div>
      </div>

      {/* Phone: one ☰ button replaces the resources, menu and hero stage. */}
      <button className="lobby-burger" aria-label="Open menu" aria-expanded={!!drawer} onClick={() => setDrawer("heroes")}>
        <span />
        <span />
        <span />
      </button>

      {/* Top-right: resources */}
      <div className="lobby-resources">
        <div className="res-pill" title="XP to spend (earned, plus bounties won, minus what you've spent)">
          <span className="res-icon xp">✦</span>
          {xpBalance(profile.totalXp, hunts.wallet).toLocaleString()}
        </div>
        <div className="res-pill" title="Relics destroyed">
          <span className="res-icon relic">◉</span>
          {profile.collection.length}
        </div>
        <div className="res-pill" title="Dungeons cleared">
          <span className="res-icon key">⚿</span>
          {profile.dungeonsCompleted}
        </div>
        <button className="res-btn" title="How to play" onClick={() => setDrawer("howto")}>
          ?
        </button>
      </div>

      {/* Title */}
      <div className="lobby-title">
        <Logo size={44} />
        <div>
          <h1>RedMort</h1>
          <p>Seek the Relic… if you dare</p>
        </div>
      </div>

      {/* Left: side menu */}
      <nav className="lobby-menu" aria-label="Lobby menu">
        {MENU.map(m => (
          <button
            key={m.id}
            className={`menu-btn ${drawer === m.id ? "active" : ""}`}
            onClick={() => setDrawer(drawer === m.id ? null : m.id)}
          >
            <span className="menu-icon">{m.icon}</span>
            <span className="menu-label">{m.label}</span>
          </button>
        ))}
      </nav>

      {/* Centre: hero showcase */}
      <div className="lobby-stage">
        <div className="stage-row">
          <button className="stage-arrow left" aria-label="Previous hero" onClick={() => session.cycleAvatar(-1)}>
            ‹
          </button>
          <div className="stage-hero" style={{ "--aura": hero.aura } as CSSProperties}>
            <div className="hero-aura" />
            <HeroSprite hero={hero} scale={heroScale} />
            <div className="hero-platform">
              <div className="platform-ring" />
              <div className="platform-ring inner" />
            </div>
          </div>
          <button className="stage-arrow right" aria-label="Next hero" onClick={() => session.cycleAvatar(1)}>
            ›
          </button>
        </div>
        <div className="hero-plate">
          <div className="hero-name">{hero.name}</div>
          <div className="hero-title">{hero.title}</div>
        </div>
      </div>

      {/* Once today's Relic is restored: a slim status strip instead of the big card. */}
      {dailyDone && (
        <div className="daily-strip">
          <span className="ds-emoji" aria-hidden="true">
            {daily.emoji ?? "☠"}
          </span>
          <div className="ds-text">
            <b>Today's Relic restored</b>
            <span>{hunts.hiddenToday.length ? "Yours is hidden · hide another tomorrow" : "Now hide one of your own"}</span>
          </div>
          {hunts.hiddenToday.length < MAX_HIDES_PER_DAY && (
            <button className="primary-btn ds-hide" onClick={openForge} disabled={checkingLogin}>
              ✎ Hide
            </button>
          )}
        </div>
      )}
      {dailyDone && forgeBlocked && <p className="muted daily-note ds-blocked">{forgeBlocked}</p>}

      {/* Right: today's Relic */}
      <div className="lobby-mode daily-card">
        <div className="mode-head">
          <span className="mode-tag">DAILY</span>
          <span className="mode-name">{daily.day ?? "Today"}</span>
        </div>
        <button className="daily-puzzle" onClick={start} aria-label={dailyDone ? "Hunt other Relics" : "Hunt today's Relic"}>
          {dailyArt ? (
            <RelicPuzzle
              picture={dailyArt.picture}
              pieces={dailyArt.pieces}
              found={dailyProgress.found}
              next={dailyDone ? null : (dailyArt.pieces.find(p => !dailyProgress.found.includes(p.index))?.index ?? null)}
              plain
            />
          ) : (
            <div className="daily-puzzle-wait" />
          )}
        </button>
        <div className="daily-status">
          {dailyDone ? (
            <>
              ☠ Curse broken · {pieceCount(daily)}/{pieceCount(daily)}
            </>
          ) : (
            <>
              Shards found <b>{dailyProgress.found.length}</b>/{pieceCount(daily)}
            </>
          )}
        </div>
        {dailyDone ? (
          <div className="daily-actions">
            {hunts.hiddenToday.length > 0 && <MyRelic id={hunts.hiddenToday.at(-1)!} count={hunts.hiddenToday.length} />}
            {forgedNote && <p className="muted daily-note">Sealed! Others can hunt it now.</p>}
            {hunts.hiddenToday.length < MAX_HIDES_PER_DAY ? (
              <button className="primary-btn" onClick={openForge} disabled={checkingLogin}>
                ✎ Hide yours
              </button>
            ) : (
              <p className="muted daily-note">You've hidden today's Relic. You can hide another tomorrow.</p>
            )}
            {forgeBlocked && <p className="muted daily-note">{forgeBlocked}</p>}
            <button className="ghost-btn" onClick={() => setDrawer("hunts")}>
              ☠ Hunt others
            </button>
          </div>
        ) : (
          <ul className="mode-rules">
            <li>Shattered into {pieceCount(daily)} shards</li>
            <li>Restore it to hide your own drawing and hunt other players'</li>
            <StreakHint />
          </ul>
        )}
      </div>

      {/* Bottom-left: tips */}
      <div className="lobby-tip" key={tip}>
        <span className="tip-tag">TIP</span>
        {TIPS[tip]}
      </div>

      {/* Bottom-right: start */}
      <button className="start-btn" onClick={start}>
        <span className="start-drips" aria-hidden="true" />
        <span className="start-main">START</span>
        <span className="start-sub">
          {dailyDone ? "Hunt others ⏎" : dailyProgress.found.length ? "Resume the hunt ⏎" : "Enter the castle ⏎"}
        </span>
      </button>

      {drawer && (
        <MenuBook
          section={drawer}
          onSelect={setDrawer}
          onClose={() => setDrawer(null)}
          stats={[
            ["✦", "XP", xpBalance(profile.totalXp, hunts.wallet)],
            ["◉", "Restored", profile.collection.length],
            ["⚿", "Cleared", profile.dungeonsCompleted],
          ]}
        >
          {drawer === "heroes" && (
            <div className="hero-grid">
              {HEROES.map((h, i) => (
                <button
                  key={h.sprite}
                  className={`hero-card ${profile.avatar === i ? "selected" : ""}`}
                  style={{ "--aura": h.aura } as CSSProperties}
                  onClick={() => session.setAvatar(i)}
                >
                  <HeroSprite hero={h} scale={4} state={profile.avatar === i ? "run" : "idle"} />
                  <span className="hc-name">{h.name}</span>
                  <span className="hc-title">{h.title}</span>
                  <span className="hc-lore">{h.lore}</span>
                  {profile.avatar === i && <span className="hc-badge">Selected</span>}
                </button>
              ))}
            </div>
          )}
          {drawer === "shop" && <WandShop earnedXp={profile.totalXp} />}
          {drawer === "vault" &&
            (profile.collection.length === 0 ? (
              <p className="muted">Your vault is empty. Restore your first Relic to see it enshrined here.</p>
            ) : (
              <ul className="vault-list">
                {[...profile.collection].reverse().map(r => (
                  <li key={`${r.relicId ?? r.seed}-${r.collectedAt}`}>
                    <span className="vault-relic">{r.emoji ?? "◉"}</span>
                    <div>
                      <div className="vault-name">{r.title ?? `Relic of Dungeon #${r.seed}`}</div>
                      <div className="muted">
                        {r.creator ? `Forged by u/${r.creator} · ` : ""}
                        {formatDuration(r.timeMs)} · {new Date(r.collectedAt).toLocaleDateString()}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
          {drawer === "chronicle" && <StatsPanel profile={profile} onReset={session.resetProgress} />}
          {drawer === "ranks" && (
            <div className="ranks">
              <div className="rank-tabs" role="tablist">
                <button role="tab" aria-selected={rankBy === "xp"} className={`ghost-btn ${rankBy === "xp" ? "on" : ""}`} onClick={() => setRankBy("xp")}>
                  ✦ Total XP
                </button>
                <button
                  role="tab"
                  aria-selected={rankBy === "streak"}
                  className={`ghost-btn ${rankBy === "streak" ? "on" : ""}`}
                  onClick={() => setRankBy("streak")}
                >
                  🔥 Longest streak
                </button>
                <button
                  role="tab"
                  aria-selected={rankBy === "today"}
                  className={`ghost-btn ${rankBy === "today" ? "on" : ""}`}
                  onClick={() => setRankBy("today")}
                >
                  ⏱ Today's fastest
                </button>
              </div>
              {rankBy === "today" && (
                <>
                  <p className="muted">Today's daily Relic: the quickest hunters, from first entering the castle to the last shard.</p>
                  {hunts.todayBoard.length === 0 ? (
                    <p className="muted">No one has restored today's Relic yet. Be the first.</p>
                  ) : (
                    <ol className="rank-list">
                      {hunts.todayBoard.map(e => (
                        <li key={e.username} className={e.username === reddit.username ? "me" : ""}>
                          <span className="rank-pos">#{e.rank}</span>
                          <span className="rank-name">
                            <Snoo user={e.username} size={26} />
                            u/{e.username}
                          </span>
                          <span className="rank-xp">⏱ {formatDuration(e.timeMs)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="rank-me">
                    {reddit.username
                      ? hunts.myTodayMs !== null
                        ? `Your time today: ${formatDuration(hunts.myTodayMs)}.`
                        : "Restore today's Relic to set a time."
                      : "Log in to Reddit to be timed."}
                  </p>
                </>
              )}
              {rankBy === "today" ? null : rankBy === "xp" ? (
                <>
                  <p className="muted">
                    The deadliest Relic hunters of {reddit.subredditName ? `r/${reddit.subredditName}` : "this subreddit"}, by total XP.
                  </p>
                  {reddit.leaderboard.length === 0 ? (
                    <p className="muted">No hunter has earned XP here yet. Be the first.</p>
                  ) : (
                    <ol className="rank-list">
                      {reddit.leaderboard.map(e => (
                        <li key={e.username} className={e.username === reddit.username ? "me" : ""}>
                          <span className="rank-pos">#{e.rank}</span>
                          <span className="rank-name">
                            <Snoo user={e.username} size={26} />
                            u/{e.username}
                          </span>
                          <span className="rank-xp">{e.totalXp.toLocaleString()} XP</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="rank-me">
                    {reddit.username
                      ? reddit.myRank
                        ? `You are #${reddit.myRank}.`
                        : "Earn XP to join the ranks."
                      : "Log in to Reddit to join the ranks."}
                  </p>
                </>
              ) : (
                <>
                  <p className="muted">The most days in a row anyone has restored the daily Relic.</p>
                  {hunts.streakBoard.length === 0 ? (
                    <p className="muted">No streaks yet. Restore today's Relic to start one.</p>
                  ) : (
                    <ol className="rank-list">
                      {hunts.streakBoard.map(e => (
                        <li key={e.username} className={e.username === reddit.username ? "me" : ""}>
                          <span className="rank-pos">#{e.rank}</span>
                          <span className="rank-name">
                            <Snoo user={e.username} size={26} />
                            u/{e.username}
                          </span>
                          <span className="rank-xp">🔥 {e.best} {e.best === 1 ? "day" : "days"}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="rank-me">
                    {reddit.username
                      ? hunts.streak.best
                        ? `Your best: ${hunts.streak.best} ${hunts.streak.best === 1 ? "day" : "days"}.`
                        : "Restore today's Relic to start a streak."
                      : "Log in to Reddit to keep a streak."}
                  </p>
                </>
              )}
            </div>
          )}
          {drawer === "howto" && (
            <ol className="howto-list">
              <li>
                Each day a new Relic is shattered into shards and hidden in a castle. Press <b>START</b> to hunt it.
              </li>
              <li>
                Move with <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd> or arrow keys. Walk up to an object and press <kbd>Space</kbd> to blast it with your wand.
              </li>
              <li>
                Follow the <b>Relic sense</b>: its waves quicken as you near a hidden shard. Where it runs wild, blast the objects. Decoys
                break in one hit; a shard's holder takes several (watch its health bar).
              </li>
              <li>
                Every blast costs a <b>charge</b>. Refill at glowing blue <b>charging shrines</b> (<kbd>E</kbd>), or pay XP to recharge. Buy
                stronger wands in the <b>Wand Shop</b>.
              </li>
              <li>
                <b>Guards</b> wake as you near a shard — <b>click</b> them to strike. They get stronger with every shard you hold. Watch
                your <b>health</b>: if it runs out, the hunt is lost.
              </li>
              <li>
                Restore the daily Relic to hide your own (once a day): draw it, set a <b>bounty</b> and hire <b>guards</b>. Hunters wager
                your bounty — if they fall, it's yours; the first to win takes the bounty.
              </li>
              <li>
                Restore the daily Relic on days in a row to build a 🔥 <b>streak</b>: each day pays more bonus XP. A{" "}
                <b>Streak Shield</b> from the shop saves it if you miss a day. Turn on <b>rank flair</b> in this menu to show your
                level and streak next to your name in the subreddit.
              </li>
            </ol>
          )}
          {drawer === "hunts" && (
            <HuntBoard
              onHunt={h => {
                setDrawer(null);
                onStart(h);
              }}
            />
          )}
        </MenuBook>
      )}

      {forging && (
        <DrawRelicModal
          earnedXp={profile.totalXp}
          onClose={() => setForging(false)}
          onForged={() => {
            setForging(false);
            setForgedNote(true);
          }}
        />
      )}
    </div>
  );
}

function drawerTitle(id: DrawerId): string {
  return {
    heroes: "Choose Your Hero",
    shop: "Wand Shop",
    vault: "Relic Vault",
    chronicle: "Chronicle",
    ranks: "Hall of Hunters",
    howto: "How to Play",
    hunts: "Other Hunters' Relics",
  }[id];
}

const SECTIONS: { id: DrawerId; icon: string; label: string }[] = [...MENU, { id: "howto", icon: "?", label: "How to Play" }];

/**
 * The menu: one window with the section list on the left and the chosen section on the right,
 * so moving between sections never closes and reopens anything.
 */
function MenuBook({
  section,
  onSelect,
  onClose,
  stats,
  children,
}: {
  section: DrawerId;
  onSelect: (id: DrawerId) => void;
  onClose: () => void;
  stats: [string, string, number][];
  children: ReactNode;
}) {
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer book" onClick={e => e.stopPropagation()} role="dialog" aria-label={drawerTitle(section)}>
        <header>
          <h2>{drawerTitle(section)}</h2>
          <button className="drawer-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="book-body">
          <nav className="book-nav" aria-label="Menu sections">
            <ul className="book-stats">
              {stats.map(([icon, label, value]) => (
                <li key={label} title={label}>
                  <span aria-hidden="true">{icon}</span>
                  <b>{value.toLocaleString()}</b>
                  <small>{label}</small>
                </li>
              ))}
            </ul>
            {SECTIONS.map(m => (
              <button
                key={m.id}
                className={`menu-btn book-tab ${section === m.id ? "active" : ""}`}
                aria-current={section === m.id ? "page" : undefined}
                title={m.label}
                onClick={() => onSelect(m.id)}
              >
                <span className="menu-icon">{m.icon}</span>
                <span className="menu-label">{m.label}</span>
              </button>
            ))}
            <div className="book-flair">
              <FlairToggle />
            </div>
          </nav>
          <div className="drawer-body book-main" key={section}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
