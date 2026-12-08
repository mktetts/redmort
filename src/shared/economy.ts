/**
 * The XP economy shared by client and server.
 *
 * Each player has lifetime **earned XP** (their profile's totalXp: level and title) and a server-held
 * **wallet** of XP spent and XP received from other players. What they can spend is
 *   balance = earned + received − spent
 * Spending (wand upgrades, recharges, hiding a Relic, wagers) and transfers between players happen
 * only on the server, so a client can't fake them.
 */

export type Wallet = {
  /** XP spent: shop, recharges, bounties, wagers. */
  spent: number;
  /** XP received from other players: won bounties, returned wagers, wagers of hunters who fell. */
  received: number;
  /** Owned wand tier (index into WANDS). */
  wand: number;
};

export const emptyWallet = (): Wallet => ({ spent: 0, received: 0, wand: 0 });
export const xpBalance = (earned: number, w: Wallet) => Math.max(0, earned + w.received - w.spent);

export type WandDef = {
  tier: number;
  name: string;
  /** Blasts per full charge. */
  charges: number;
  /** Damage per blast. */
  power: number;
  /** XP to buy. */
  price: number;
  blurb: string;
};

export const WANDS: readonly WandDef[] = [
  { tier: 0, name: "Apprentice's Twig", charges: 12, power: 1, price: 0, blurb: 'Every hunter starts with one.' },
  { tier: 1, name: 'Willow Wand', charges: 15, power: 1, price: 80, blurb: 'Bends, but never breaks.' },
  { tier: 2, name: 'Yew Wand', charges: 18, power: 1, price: 150, blurb: 'Holds half again the charge.' },
  { tier: 3, name: 'Rowan Wand', charges: 20, power: 2, price: 260, blurb: 'Splits rotten wood like kindling.' },
  { tier: 4, name: 'Bone Wand', charges: 22, power: 2, price: 380, blurb: 'Carved from something that hunted, once.' },
  { tier: 5, name: 'Ashen Wand', charges: 26, power: 2, price: 520, blurb: 'Still warm from the pyre it was pulled from.' },
  { tier: 6, name: 'Moonsilver Wand', charges: 28, power: 3, price: 700, blurb: 'Brightest in the darkest halls.' },
  { tier: 7, name: 'Stormcaller Wand', charges: 30, power: 3, price: 900, blurb: 'Crackles with storm-forged power.' },
  { tier: 8, name: 'Emberheart Wand', charges: 34, power: 4, price: 1150, blurb: 'A coal that never cools beats in its core.' },
  { tier: 9, name: 'Frostfang Wand', charges: 38, power: 4, price: 1450, blurb: 'Bites through stone and leaves it rimed.' },
  { tier: 10, name: 'Voidglass Wand', charges: 42, power: 5, price: 1800, blurb: 'Light bends wrong around its tip.' },
  { tier: 11, name: 'Starfall Wand', charges: 48, power: 5, price: 2400, blurb: 'Forged from a fallen star. Nothing stands twice.' },
];
export const wandOf = (tier: number): WandDef => WANDS[Math.max(0, Math.min(WANDS.length - 1, tier))]!;

/** XP to refill the wand completely, mid-hunt. */
export const RECHARGE_COST = 25;

/** Hiding a Relic: the bounty a successful hunter wins (and must wager to enter). */
export const BOUNTY_MIN = 10;
export const BOUNTY_MAX = 1000;
/** Guards: monsters that wake to defend the pieces of a hidden Relic. */
export const GUARD_PRICE = 15;
export const GUARDS_MAX = 18;
/** Guards defending the daily Relic (one per piece). */
export const DAILY_GUARDS = 6;

/** Hits (at power 1) needed to break the object hiding a given piece: 2–5, the same for every hunter. */
export function pieceHealth(seed: number, index: number): number {
  let h = (seed ^ (index * 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return 2 + (h % 4);
}

/** How a hidden Relic's guards are shared out between its pieces (earlier pieces get the remainder). */
export function guardsForPiece(total: number, pieces: number, index: number): number {
  return Math.floor(total / pieces) + (index < total % pieces ? 1 : 0);
}

export const PLAYER_MAX_HP = 100;
