<p align="center">
  <img src="logo.png" alt="RedMort" width="360">
</p>

<p align="center"><b>A daily Relic hunt, played inside a Reddit post.</b><br>
Hunt today's Relic · Hide your own · Keep your streak</p>

---

## Inspiration

The best daily games on the internet are tiny rituals: one puzzle a day, the same for everyone, and then
everybody compares notes. We wanted that ritual to live *inside* Reddit, where the comparing already
happens. We also love dungeon crawlers and hide-and-seek, and asked: what if the daily puzzle were a
haunted castle, and what if, after you solve it, you could hide something of your own for the rest of
the subreddit to find?

## What it does

RedMort is a dark-fantasy dungeon hunt that runs in a Reddit post.

- **A new hunt every day.** At 00:00 UTC the app posts a fresh hunt to the subreddit. Everyone hunts the
  same Relic that day: a picture shattered into 6 jigsaw shards, hidden in chests, bookshelves, statues
  and crates across a procedurally generated castle.
- **Follow the Relic sense.** A pulsing wave and a radar sound quicken as you near a shard. Blast objects
  with your wand to break them open; the ones holding a shard take several hits.
- **Guards and danger.** Guards wake to defend each shard: click or tap to strike them. Watch your health
  and your wand's charge, and refill it for free at a charging shrine.
- **Pick your hero and wand.** 10 heroes and 12 wands, bought with the XP you earn.
- **Hide your own Relic.** After restoring the daily, draw a Relic, set a bounty and hire guards. It is
  shattered and hidden in a castle for other players to find.
- **Hunt other players' Relics.** Wager XP to enter. Restore it first to win the bounty; fall, and the hider
  keeps your wager.
- **Reddit-native, from the feed card to the comments:**
  - **Streaks:** restore the daily on consecutive days for bonus XP; Streak Shields save a missed day.
  - **Rank flair:** opt in to wear your title, level and streak as subreddit flair, updated as you play.
  - **Snoovatars** on the leaderboards, the hunt board, your profile and the feed card.
  - **Share my run:** post your time and streak as a comment from your own account, under the app's pinned
    prompt, with an optional message.
  - **Three leaderboards:** total XP, longest streak, and today's fastest (server-timed).
- **Plays on phone and desktop:** touch controls, a joystick and layouts for portrait, landscape and full
  screen.

## How we built it

- **Devvit Web** (Reddit's developer platform): the game is a web app inside a custom post. The feed shows a
  light card (your level, streak and the top 3); **Enter the castle** opens the full game in expanded mode.
- **Client:** React + TypeScript for the lobby, menus and HUD; **Phaser 3** for the dungeon. The two talk
  through an event bus. Built with Vite.
- **Server:** a Hono API on Devvit's serverless backend, with **Devvit Redis** per subreddit installation
  for profiles, wallets, runs, streaks, hidden Relics and leaderboards.
- **Reddit APIs:** scheduled posts (cron), post flair, user flair, Snoovatars, and comments posted as the
  user, with a pinned app comment as the share prompt.
- **Fair play by design:** the player's identity always comes from Reddit on the server; progress only moves
  forward; XP per save is capped; and solve times are measured by the server's clock, not reported by the
  browser.
- **Procedural castles:** each Relic's seed generates rooms, corridors, decoys, traps and shrines. The same
  day gives everyone the same castle, and shard placement is tested across hundreds of seeds with Vitest.
- **Art:** the 0x72 DungeonTileset II for heroes and tiles, a painted parchment UI, and our own backgrounds.

## Challenges we ran into

- **One game, many windows.** A Reddit post can be a small feed card, an expanded view, full screen, a phone
  in portrait or landscape, or a zoomed-in desktop browser. Getting the lobby, the HUD and the touch controls
  to feel right in every one took many rounds.
- **Playing by Reddit's rules for comments.** Sharing a score must be the player's explicit choice, posted
  under a single pinned app comment, never automatic. We designed *Share my run* around that.
- **No key scan in Redis.** Every index (players, hidden Relics, solvers, streaks) had to be designed up
  front so the game could always find its own data.
- **Trusting nothing from the browser.** Wagers, bounties, streaks and timing all had to be settled on the
  server so the economy and leaderboards stay fair.
- **Snoovatars aren't universal.** Players who never built an avatar don't have one, so we added a lettered
  fallback and re-check missing avatars after an hour instead of a week.

## Accomplishments that we're proud of

- A complete daily loop: hunt, restore, earn, hide, and hunt others, with real stakes in XP.
- Player-made content: every Relic hidden by a player is their own drawing, turned into a jigsaw and a castle.
- Deep Reddit integration that feels native rather than bolted on: streaks, flair, Snoovatars, comments and
  a daily post, all opt-in where they touch a player's identity.
- A horror atmosphere (lightning, fog, embers, a radar-like Relic sense) that still runs smoothly on phones.

## What we learned

- How Devvit Web splits a game between an inline feed card and an expanded view, and how much the first
  card matters for getting people to play.
- That "Reddit-native" is mostly about respect: features that use a player's name, avatar or account
  (flair, comments) should be explicit choices.
- How to make a server-authoritative game economy with a key-value store, and how to keep it testable.

## What's next for RedMort

- Weekly events: themed castles, boss guards and limited-time Relics.
- More ways to hide a Relic: traps and puzzles chosen by the hider.
- Subreddit vs. subreddit: let communities hide Relics for each other.
- Moderator tools: pick the daily Relic, feature great player drawings, and run seasonal leaderboards.
- More heroes, wands and accessibility options (sound, contrast and motion settings).

---

## Appendix: developer notes

### Run it

Requires Node 22+.

```bash
npm install
npm run login        # one-time: authorise the Devvit CLI with your Reddit account (opens a browser)
npm run dev          # devvit playtest: uploads a dev build and creates/uses a private test subreddit
```

`npm run dev` prints the playtest subreddit URL. Open it, then use the subreddit's **⋯ (mod tools) → Create a RedMort post**
menu item. Installing the app also creates a post automatically. Keep `npm run dev` running and edits rebuild and reload in that
subreddit.

| Script | What it does |
|---|---|
| `npm run build` | Production build into `dist/` |
| `npm run type-check` | `tsc --build` across client, server and shared |
| `npm test` | Vitest: dungeon generator (400 seeds), profile merge rules and streaks |
| `npm run deploy` | Type-check, lint and `devvit upload` |
| `npm run launch` | Deploy and `devvit publish` (submits the app for review) |

### How it fits together

| Part | Where | What it does |
|---|---|---|
| Feed card (inline) | `src/client/splash.html`, `splash.tsx` | Your level, streak and rank, the subreddit's top 3, **Enter the castle** (opens expanded mode) |
| Game (expanded) | `src/client/game.html`, `game.tsx`, `app/`, `game/` | The full game: lobby, React UI, Phaser dungeon |
| Server | `src/server/` (Hono) | The game API, the mod menu item, the install trigger and the daily scheduled post |
| Shared | `src/shared/` | Types and rules used by both client and server (profile, economy, streaks, Relics) |

- The player ID is the Reddit username, from `reddit.getCurrentUsername()` on the server; any username a client sends is ignored.
- Devvit Redis is per installation, so each subreddit has its own progress and leaderboards. Logged-out viewers can play, but
  nothing is saved.
- Saves are merged on the server, so progress only moves forward; one save can add at most 3000 XP.
- The daily post runs on `scheduler.tasks.post-new-hunt` in `devvit.json`, once a day at 00:00 UTC (`"0 0 * * *"`), when the
  new daily Relic begins. Posts are numbered from a Redis counter.

### Game rules in brief (`src/shared/economy.ts`)

- **Wand:** each blast costs one charge. Decoys break in one hit; a shard's holder has 2–5 health. Refill at one of the 3
  charging shrines per castle (once each), or pay XP.
- **Guards** wake when the hero comes within 8 tiles of a shard; clicking or tapping a monster strikes it.
- **Health:** 100 HP; at 0 the hunt fails and its progress is lost.
- **XP is a currency:** hiding costs the bounty plus a price per guard. Hunting a player's Relic holds a wager equal to its
  bounty; falling gives it to the hider; the first to restore it wins the bounty and their wager back.
- **Wand Shop:** 12 wands from Apprentice's Twig to Starfall, plus Streak Shields (up to 3).

### Redis keys

| Redis key | Holds |
| --- | --- |
| `redmort:profile:<user>` | the player's profile (JSON) |
| `redmort:leaderboard:xp` | sorted set: total XP per player |
| `redmort:daily:<day>` | the day's Relic |
| `redmort:hx:<id>`, `redmort:hx:index` | forged Relics (with the drawing) and their newest-first index |
| `redmort:hx:by:<user>` | the player's hidden Relics by time (one per UTC day) |
| `redmort:hx:claim:<id>` | who claimed a Relic's bounty |
| `redmort:attempt:<user>:<id>` | the wager a hunter is holding on a Relic |
| `redmort:wallet:<user>` | hash: XP `spent`, `received`, owned `wand` |
| `redmort:streak:<user>` | hash: daily streak `current`, `best`, `lastDay`, Streak `shields` held |
| `redmort:streaks` | sorted set: longest streak per player (the streak leaderboard) |
| `redmort:flair:<user>` | `1` when the player chose to wear their rank as subreddit flair |
| `redmort:avatar:<user>` | cached Snoovatar URL, expires after 7 days (`''` = none, rechecked after 1 hour) |
| `redmort:prompt:<postId>` | the post's pinned "share your run" comment |
| `redmort:shared:<postId>:<relic>:<user>` | the comment a player shared for that run (one per run per post) |
| `redmort:run:<user>:<id>` | a player's found shards |
| `redmort:solvers:<id>` | who has restored a Relic |
| `redmort:start:<user>:<id>` | when a hunter first entered that castle on this run (set once, expires after 3 days) |
| `redmort:times:<id>` | solve times in ms, server-measured, for the "Today's fastest" ranks |

### Credits

- Dungeon tiles and heroes: 16x16 DungeonTileset II by 0x72 (CC0).
- Painted UI: CC0 art by Chloe Wolfe, pzuh and Fat Owl Games via OpenGameArt (see `src/client/assets/ui/LICENSE.md`).
- Fonts (OFL, self-hosted): Cinzel (buttons, headings, UI), Creepster and IM Fell English.
- Wand cursor: drawn for this project.
