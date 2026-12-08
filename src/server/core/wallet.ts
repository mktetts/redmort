import { redis } from '@devvit/web/server';
import { emptyWallet, xpBalance, type Wallet } from '../../shared/economy';
import { loadProfile, syncRank } from './store';

/*
 * redmort:wallet:<user>   hash { spent, received, wand } — server-only; never taken from a client save.
 * Counters move with HINCRBY so concurrent spends and transfers don't overwrite each other.
 */
const walletKey = (user: string) => `redmort:wallet:${user}`;

export async function getWallet(user: string): Promise<Wallet> {
  const h = await redis.hGetAll(walletKey(user));
  const n = (v: string | undefined) => (v ? Math.max(0, Number.parseInt(v, 10) || 0) : 0);
  return h ? { spent: n(h.spent), received: n(h.received), wand: n(h.wand) } : emptyWallet();
}

export async function balanceOf(user: string): Promise<number> {
  const [profile, wallet] = await Promise.all([loadProfile(user), getWallet(user)]);
  return xpBalance(profile.totalXp, wallet);
}

export class NotEnoughXp extends Error {
  constructor(
    readonly needed: number,
    readonly have: number,
  ) {
    super(`You need ${needed} XP but have ${have}`);
  }
}

/** Spend XP, or throw NotEnoughXp. */
export async function spend(user: string, amount: number): Promise<Wallet> {
  if (amount > 0) {
    const have = await balanceOf(user);
    if (have < amount) throw new NotEnoughXp(amount, have);
    await redis.hIncrBy(walletKey(user), 'spent', amount);
    await syncRank(user);
  }
  return getWallet(user);
}

/** Give XP to a player (bounties, returned wagers, wagers of fallen hunters). */
export async function credit(user: string, amount: number): Promise<Wallet> {
  if (amount > 0) {
    await redis.hIncrBy(walletKey(user), 'received', amount);
    await syncRank(user);
  }
  return getWallet(user);
}

export async function setWand(user: string, tier: number): Promise<void> {
  await redis.hSet(walletKey(user), { wand: String(tier) });
}

export async function deleteWallet(user: string): Promise<void> {
  await redis.del(walletKey(user));
}
