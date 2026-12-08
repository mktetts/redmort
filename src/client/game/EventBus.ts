import type { Dungeon, MessageTone } from "../types/game";

export interface HeroStatus {
  hp: number;
  maxHp: number;
  charge: number;
  maxCharge: number;
  power: number;
}

/** Events crossing the React ⇄ Phaser boundary. */
export interface GameEvents {
  // Phaser → React
  "scene:ready": void;
  "dungeon:started": { seed: number };
  "player:moved": { tx: number; ty: number; explored: Uint8Array };
  "focus:changed": { objectId: string; name: string; description: string } | null;
  "game:message": { text: string; tone: MessageTone };
  /** A wand blast was fired (`hit`: it struck something it could affect). */
  "wand:blast": { hit: boolean };
  /** Health and wand charge changed. */
  "hero:status": HeroStatus;
  /** Health reached zero: the hunt is lost. */
  "player:died": void;
  /** Guards woke near a shard. */
  "guards:woke": { count: number; name: string };
  "enemy:killed": { name: string };
  /** A Relic piece flew out of its holder and reached the hero. */
  "piece:found": { index: number };
  /**
   * The Relic sense: how close (by walking distance) the nearest unfound shard is.
   * `strength` runs 0 (nothing within range) to 1 (right beside it); `index` is that shard, or null when none remain.
   */
  "sense:changed": { index: number | null; strength: number };
  "puzzle:solved": { label: string };
  "trap:triggered": void;
  // React → Phaser
  "dungeon:load": Dungeon;
  "cmd:cast": void;
  /** Refill the wand (paid for with XP on the React side). */
  "cmd:recharge": void;
  /** A new wand was bought mid-hunt. */
  "cmd:wand": { tier: number };
  "cmd:inspect": void;
  /** Analog movement from on-screen touch controls, each axis in -1..1. */
  "cmd:move": { x: number; y: number };
}

type Handler<T> = (payload: T) => void;

class TypedBus<E> {
  // One map holds every event's handlers; `on`/`emit` keep each key's payload type matched to its handlers.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private handlers = new Map<keyof E, Set<Handler<any>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  off<K extends keyof E>(event: K, handler: Handler<E[K]>): void {
    this.handlers.get(event)?.delete(handler);
  }

  emit<K extends keyof E>(event: K, ...payload: E[K] extends void ? [] : [E[K]]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const h of [...set]) h(payload[0]);
  }
}

export const EventBus = new TypedBus<GameEvents>();
