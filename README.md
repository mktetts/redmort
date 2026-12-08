# RedMort — a Reddit (Devvit Web) game

A Relic lies shattered somewhere in a cursed, procedurally generated castle. Follow the Relic sense,
blast objects open with your wand, fight off the guards and piece the Relic back together. RedMort runs inside a Reddit post and saves
every player's progress to the subreddit, keyed by their Reddit username.

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Feed card (inline) | `src/client/splash.html`, `splash.tsx` | Light card in the feed: your level and rank, the subreddit's top 3, **Enter the castle** (opens expanded mode) |
| Game (expanded) | `src/client/game.html`, `game.tsx`, `app/`, `game/` | The full game: lobby, React UI, Phaser dungeon |
| Server | `src/server/` (Hono) | `/api/init`, `/api/profile`, `/api/profile/reset`, `/api/leaderboard`; mod menu item and install trigger that create the game post |
| Shared | `src/shared/` | Profile type, sanitising and merge rules, API types (used by client and server) |

**Identity and storage**
- The player ID is the Reddit username, from `reddit.getCurrentUsername()` on the server. Any username a client sends is ignored.
- Each profile is stored as JSON at `redmort:profile:<username>`. The leaderboard is a sorted set, `redmort:leaderboard:xp`.
- Devvit Redis is per installation, so each subreddit has its own progress and leaderboard.

**Saving rules:**
- Saves are merged on the server, so progress only moves forward.
- One save can add at most 3000 XP.
- Resetting progress is a separate endpoint that clears your profile and removes you from the leaderboard.

Logged-out viewers can play, but nothing is saved.

## The daily Relic

- Each UTC day the first visitor's request picks a random emoji (`DAILY_EMOJIS` in `src/shared/relic.ts`) and a castle seed; everyone hunts the same one that day.
- The picture is cut into 6 jigsaw shards (2×3, tabs seeded from the Relic) and hidden in chests, bookshelves, statues and crates across different chambers. The Relic modal shows each shard flying into place and which shard to seek next.
- Every shard is saved to Redis as it's found, so leaving mid-hunt keeps progress. Dying loses it.
- After restoring the daily, a player may draw and seal **one** Relic of their own per UTC day, and hunt other players' drawings (`Hunt Others`), never their own.

## Combat, wand and XP economy (`src/shared/economy.ts`)

- **One wand.** `Space` fires a blast at the object in reach; each blast costs one charge. Decoys break in one hit; a shard's holder has 2–5 health (`pieceHealth`, seeded). Traps break in one blast.
- **Charge.** When the wand is empty, refill it at one of the 3 glowing **charging shrines** per castle (`E`, once each), or pay `RECHARGE_COST` XP.
- **Guards.** When the hero comes within 8 tiles (walking distance) of a shard, its guards wake and chase. Clicking or tapping a monster strikes it (free). Monster tier rises with shards held: tiny zombie → goblin → imp → skeleton → masked orc → chort.
- **Health.** 100 HP, shown at the top. Bites and hex spikes hurt; at 0 the hunt fails and its progress is lost.
- **XP is a currency.** Balance = XP earned in play + XP received − XP spent. Hiding costs the bounty plus `GUARD_PRICE` per guard. Hunting a player's Relic holds a wager equal to its bounty; falling gives the wager to the hider; the first hunter to restore it gets the bounty plus the wager back. Later winners pay and get back nothing (the bounty is claimed).
- **Wand Shop** (lobby and the hide dialog): Apprentice's Twig → Yew → Bone → Stormcaller wands, more charge and damage.

| Redis key | Holds |
| --- | --- |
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

## New hunts on a schedule

`devvit.json` → `scheduler.tasks.post-new-hunt` posts a fresh game ("RedMort — Hunt #N: …") to the subreddit
on a cron schedule. It is currently **every hour** for testing:

```json
"cron": "0 * * * *"
```

For the live game, change it to once a day, e.g. `"0 0 * * *"` (midnight UTC). Cron times are in UTC.
The handler is `src/server/routes/scheduler.ts`; posts are numbered from a Redis counter.

## Run it

Requires Node 22+.

```bash
npm install
npm run login        # one-time: authorise the Devvit CLI with your Reddit account (opens a browser)
npm run dev          # devvit playtest: uploads a dev build and creates/uses a private test subreddit
```

`npm run dev` prints the playtest subreddit URL. Open it, then use the subreddit's **⋯ (mod tools) → Create a RedMort post** menu item. Installing the app also creates a post automatically. Keep `npm run dev` running and edits rebuild and reload in that subreddit.

Other scripts:

| Script | What it does |
|---|---|
| `npm run build` | Production build into `dist/` |
| `npm run type-check` | `tsc --build` across client, server and shared |
| `npm test` | Vitest: dungeon generator (400 seeds) and profile merge rules |
| `npm run deploy` | Type-check, lint and `devvit upload` |
| `npm run launch` | Deploy and `devvit publish` (submits the app for review) |

## Credits

- Dungeon tiles and heroes: 16x16 DungeonTileset II by 0x72 (CC0).
- Painted UI: CC0 art by Chloe Wolfe, pzuh and Fat Owl Games via OpenGameArt (see `src/client/assets/ui/LICENSE.md`).
- Fonts (OFL, self-hosted): Cinzel (buttons, headings, UI), Creepster and IM Fell English.
- Wand cursor: drawn for this project.
