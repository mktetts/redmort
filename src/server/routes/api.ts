import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  AttemptResponse,
  CommunityResponse,
  FailResponse,
  ShopRequest,
  WalletResponse,
  ErrorResponse,
  ForgeRequest,
  ForgeResponse,
  RelicResponse,
  HuntResponse,
  InitResponse,
  PieceFoundRequest,
  LeaderboardResponse,
  SaveProfileRequest,
  SaveProfileResponse,
  FlairRequest,
  FlairResponse,
  ShareRequest,
  ShareResponse,
  StartResponse,
} from '../../shared/api';
import { createDefaultProfile, mergeProgress, sanitizeProfile } from '../../shared/profile';
import { emptyProgress, isValidDrawing, MAX_HIDES_PER_DAY } from '../../shared/relic';
import { emptyWallet, RECHARGE_COST, WANDS } from '../../shared/economy';
import { deleteWallet, getWallet, NotEnoughXp, setWand, spend } from '../core/wallet';
import {
  activeWager,
  dataEpoch,
  registerUser,
  BadStake,
  failHunt,
  fastestSolvers,
  markStarted,
  forgeRelic,
  startAttempt,
  wagerFor,
  getDaily,
  getRelic,
  hasRestoredDaily,
  hiddenToday,
  listCommunity,
  loadProgress,
  recordPiece,
} from '../core/relic';
import { deleteProfile, loadProfile, rankOf, storeProfile, topPlayers } from '../core/store';
import {
  buyShield,
  deleteStreak,
  flairOptIn,
  flairText,
  getStreak,
  onDailyRestored,
  setFlairOptIn,
  syncFlair,
  topStreaks,
  TooManyShields,
} from '../core/streak';
import { emptyStreak } from '../../shared/streak';
import { snoovatars } from '../core/snoo';
import { AlreadyShared, NoPrompt, shareRun } from '../core/comments';
import { levelInfo } from '../../shared/levels';

export const api = new Hono();

const fail = (message: string) => ({ status: 'error', message }) satisfies ErrorResponse;

api.get('/init', async (c) => {
  const { postId, subredditName } = context;
  if (!postId) return c.json(fail('postId is missing from the Devvit context'), 400);
  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const [profile, leaderboard, myRank, daily] = await Promise.all([
      username ? loadProfile(username) : Promise.resolve(createDefaultProfile('Wandering Soul')),
      topPlayers(10),
      username ? rankOf(username) : Promise.resolve(null),
      getDaily(),
    ]);
    const [dailyProgress, forged, wallet, epoch, streak, flair, streakBoard] = await Promise.all([
      username ? loadProgress(username, daily) : emptyProgress(daily.id),
      username ? hiddenToday(username) : [],
      username ? getWallet(username) : emptyWallet(),
      dataEpoch(),
      username ? getStreak(username) : emptyStreak(),
      username ? flairOptIn(username) : false,
      topStreaks(10),
    ]);
    if (username) await registerUser(username);
    const today = await fastestSolvers(daily.id, username);
    const snoo = await snoovatars([
      username,
      ...leaderboard.map((e) => e.username),
      ...streakBoard.map((e) => e.username),
      ...today.board.map((e) => e.username),
    ]);
    return c.json<InitResponse>({
      type: 'init',
      postId,
      subredditName: subredditName ?? '',
      username,
      profile,
      leaderboard,
      myRank,
      daily,
      dailyProgress,
      hiddenToday: forged,
      wallet,
      epoch,
      streak,
      flair,
      streakBoard,
      todayBoard: today.board,
      myTodayMs: today.mine,
      snoo,
    });
  } catch (error) {
    console.error('init failed', error);
    return c.json(fail(error instanceof Error ? error.message : 'init failed'), 500);
  }
});

/** Save progress. The Reddit username from the request context is the player id; the payload's is ignored. */
api.post('/profile', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to save your progress'), 401);
  try {
    const body = await c.req.json<SaveProfileRequest>();
    if (body?.epoch !== undefined && body.epoch !== (await dataEpoch()))
      return c.json(fail('The castle was reset — reload to start fresh'), 409);
    const incoming = sanitizeProfile(body?.profile, username);
    const stored = await loadProfile(username);
    const merged = mergeProgress(stored, incoming);
    await storeProfile(merged);
    if (levelInfo(merged.totalXp).level !== levelInfo(stored.totalXp).level) await syncFlair(username);
    return c.json<SaveProfileResponse>({ type: 'saved', profile: merged, myRank: await rankOf(username) });
  } catch (error) {
    console.error('save failed', error);
    return c.json(fail('Could not save progress'), 500);
  }
});

api.post('/profile/reset', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to reset your progress'), 401);
  await Promise.all([deleteProfile(username), deleteWallet(username), deleteStreak(username)]);
  return c.json<SaveProfileResponse>({ type: 'saved', profile: createDefaultProfile(username), myRank: null });
});

api.get('/leaderboard', async (c) => {
  const username = await reddit.getCurrentUsername();
  const [entries, myRank, streakBoard, today] = await Promise.all([
    topPlayers(10),
    username ? rankOf(username) : Promise.resolve(null),
    topStreaks(10),
    getDaily().then((d) => fastestSolvers(d.id, username ?? null)),
  ]);
  const snoo = await snoovatars([
    username,
    ...entries.map((e) => e.username),
    ...streakBoard.map((e) => e.username),
    ...today.board.map((e) => e.username),
  ]);
  return c.json<LeaderboardResponse>({
    type: 'leaderboard',
    entries,
    myRank,
    streakBoard,
    todayBoard: today.board,
    myTodayMs: today.mine,
    snoo,
  });
});

/** A Relic to hunt (the full definition, with its drawing) and the viewer's progress on it. */
api.get('/relic/:id', async (c) => {
  const h = await getRelic(c.req.param('id'));
  if (!h) return c.json(fail('That Relic has crumbled to dust'), 404);
  const username = await reddit.getCurrentUsername();
  const progress = username ? await loadProgress(username, h) : emptyProgress(h.id);
  return c.json<RelicResponse>({ type: 'relic', relic: h, progress });
});

/** The hunter entered the castle: start the server's clock for their solve time. */
api.post('/relic/:id/start', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to be timed'), 401);
  const h = await getRelic(c.req.param('id'));
  if (!h) return c.json(fail('That Relic has crumbled to dust'), 404);
  if (h.creator === username) return c.json(fail("You can't hunt a Relic you hid yourself"), 403);
  await markStarted(username, h);
  return c.json<StartResponse>({ type: 'started' });
});

/** Record a found piece. Logged-out hunters keep progress only in the page. */
api.post('/relic/:id/piece', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to save your hunt'), 401);
  const h = await getRelic(c.req.param('id'));
  if (!h) return c.json(fail('That Relic has crumbled to dust'), 404);
  if (h.creator === username) return c.json(fail("You can't hunt a Relic you hid yourself"), 403);
  if (wagerFor(h) > 0 && (await activeWager(username, h)) === null)
    return c.json(fail('Place your wager before hunting this Relic'), 403);
  const body = await c.req.json<PieceFoundRequest>().catch(() => null);
  const before = await loadProgress(username, h);
  const { progress, reward } = await recordPiece(username, h, Number(body?.index));
  // Today's daily Relic (not an older one) just restored: the streak grows.
  const restoredDaily = h.kind === 'daily' && !before.completedAt && !!progress.completedAt && h.id === (await getDaily()).id;
  const streakGain = restoredDaily ? await onDailyRestored(username) : undefined;
  return c.json<HuntResponse>({
    type: 'hunt',
    progress,
    ...(reward || streakGain ? { wallet: await getWallet(username) } : {}),
    ...(reward ? { reward } : {}),
    ...(streakGain ? { streakGain } : {}),
  });
});

/** Other players' Relics, unlocked once the viewer has restored today's. */
api.get('/community', async (c) => {
  const username = await reddit.getCurrentUsername();
  const unlocked = !!username && (await hasRestoredDaily(username));
  const entries = unlocked ? await listCommunity(username) : [];
  const snoo = await snoovatars(entries.map((e) => e.relic.creator));
  return c.json<CommunityResponse>({ type: 'community', unlocked, entries, snoo });
});

/** Forge a Relic from a drawing: once a day, after restoring the daily one. */
api.post('/forge', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to forge a Relic'), 401);
  if (!(await hasRestoredDaily(username))) return c.json(fail("Restore today's Relic before forging your own"), 403);
  if ((await hiddenToday(username)).length >= MAX_HIDES_PER_DAY)
    return c.json(fail('You have already hidden a Relic today. Hide another tomorrow.'), 429);
  const body = await c.req.json<ForgeRequest>().catch(() => null);
  if (!isValidDrawing(body?.image)) return c.json(fail('That drawing could not be sealed (too large or not a picture)'), 400);
  try {
    const relic = await forgeRelic(username, body.title, body.image, Number(body.bounty), Number(body.guards));
    const { image: _image, ...listing } = relic;
    return c.json<ForgeResponse>({ type: 'forged', relic: listing, wallet: await getWallet(username) });
  } catch (e) {
    if (e instanceof NotEnoughXp) return c.json(fail(`Not enough XP: the bounty and guards cost ${e.needed}, you have ${e.have}`), 402);
    if (e instanceof BadStake) return c.json(fail(e.message), 400);
    throw e;
  }
});

/** Enter a player's Relic, holding the wager (its bounty) until the hunt is won or lost. */
api.post('/relic/:id/attempt', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to hunt other players\' Relics'), 401);
  const h = await getRelic(c.req.param('id'));
  if (!h || h.kind !== 'player') return c.json(fail('That Relic has crumbled to dust'), 404);
  if (h.creator === username) return c.json(fail("You can't hunt a Relic you hid yourself"), 403);
  if (!(await hasRestoredDaily(username))) return c.json(fail("Restore today's Relic first"), 403);
  try {
    const wager = await startAttempt(username, h);
    return c.json<AttemptResponse>({ type: 'attempt', wager, wallet: await getWallet(username) });
  } catch (e) {
    if (e instanceof NotEnoughXp) return c.json(fail(`This hunt needs a ${e.needed} XP wager — you have ${e.have} XP`), 402);
    throw e;
  }
});

/** The hunter fell in the castle: the run is lost (and a wager goes to the hider). */
api.post('/relic/:id/fail', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json<FailResponse>({ type: 'failed', lostWager: 0, to: null, wallet: emptyWallet() });
  const h = await getRelic(c.req.param('id'));
  if (!h) return c.json(fail('That Relic has crumbled to dust'), 404);
  const { lostWager, to } = await failHunt(username, h);
  return c.json<FailResponse>({ type: 'failed', lostWager, to, wallet: await getWallet(username) });
});

/** The shop: wand upgrades, and a full wand recharge mid-hunt. */
api.post('/shop', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to use the shop'), 401);
  const body = await c.req.json<ShopRequest>().catch(() => null);
  try {
    if (body?.item === 'recharge') {
      await spend(username, RECHARGE_COST);
    } else if (body?.item === 'shield') {
      const streak = await buyShield(username);
      return c.json<WalletResponse>({ type: 'wallet', wallet: await getWallet(username), streak });
    } else if (body?.item === 'wand') {
      const wand = WANDS[body.tier];
      const owned = (await getWallet(username)).wand;
      if (!wand || body.tier <= owned) return c.json(fail('You already own a better wand'), 400);
      await spend(username, wand.price);
      await setWand(username, wand.tier);
    } else {
      return c.json(fail('Unknown item'), 400);
    }
    return c.json<WalletResponse>({ type: 'wallet', wallet: await getWallet(username) });
  } catch (e) {
    if (e instanceof NotEnoughXp) return c.json(fail(`Not enough XP: it costs ${e.needed}, you have ${e.have}`), 402);
    if (e instanceof TooManyShields) return c.json(fail(e.message), 400);
    throw e;
  }
});

/** Testing only (admins): delete ALL game data so the game can be played from scratch. */
/**
 * Share a restored Relic as a comment, from the player's account. Only on the player's request (a button),
 * only for a run they actually finished, and once per run per post.
 */
api.post('/share', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to comment'), 401);
  const { postId } = context;
  if (!postId) return c.json(fail('This post could not be found'), 400);
  const body = await c.req.json<ShareRequest>().catch(() => null);
  const h = body?.relicId ? await getRelic(body.relicId) : null;
  if (!h) return c.json(fail('That Relic has crumbled to dust'), 404);
  if (!(await loadProgress(username, h)).completedAt) return c.json(fail('Restore the Relic before sharing your run'), 403);
  try {
    const r = await shareRun(username, postId, h, {
      timeMs: Number(body?.timeMs),
      hero: String(body?.hero ?? ''),
      message: String(body?.message ?? ''),
    });
    return c.json<ShareResponse>({ type: 'shared', ...r });
  } catch (e) {
    if (e instanceof AlreadyShared) return c.json(fail(e.message), 409);
    if (e instanceof NoPrompt) return c.json(fail(e.message), 503);
    console.error('RedMort: share failed', e);
    return c.json(fail('Reddit refused the comment. Try again in a moment.'), 502);
  }
});

/** Wear (or stop wearing) your RedMort rank as this subreddit's user flair. */
api.post('/flair', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json(fail('Log in to Reddit to wear flair'), 401);
  const body = await c.req.json<FlairRequest>().catch(() => null);
  const on = await setFlairOptIn(username, !!body?.on);
  return c.json<FlairResponse>({ type: 'flair', on, text: on ? await flairText(username) : null });
});

