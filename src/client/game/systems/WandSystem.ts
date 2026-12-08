import { OBJECTS } from "../../data/objects";
import type { DungeonObject, MessageTone } from "../../types/game";

/** Runtime state of one dungeon object. */
export interface ObjectState {
  def: DungeonObject;
  /** Hits left before it breaks open (decoys 1; piece holders their piece's health). */
  hp: number;
  maxHp: number;
  /** Broken open and searched. */
  searched: boolean;
  /** Traps: the hex is broken. */
  disarmed: boolean;
  /** Shrines: already drained. */
  used: boolean;
  /** Its Relic piece has been taken (this visit or an earlier one). */
  pieceTaken: boolean;
}

export type BlastEffect =
  | { type: "damage"; amount: number }
  | { type: "break" }
  | { type: "disarm" }
  | { type: "piece"; index: number }
  | { type: "puzzle"; label: string };

export interface BlastResult {
  effects: BlastEffect[];
  message: string;
  tone: MessageTone;
}

/**
 * `collected`: pieces found on an earlier visit — their holders start already broken open.
 * `pieceHp`: hits to break each piece's holder (at wand power 1), by piece index.
 */
export function createObjectState(def: DungeonObject, collected: readonly number[] = [], pieceHp: readonly number[] = []): ObjectState {
  const holdsPiece = def.pieceIndex !== undefined;
  const taken = holdsPiece && collected.includes(def.pieceIndex!);
  const maxHp = holdsPiece ? Math.max(1, pieceHp[def.pieceIndex!] ?? 2) : 1;
  return { def, hp: taken ? 0 : maxHp, maxHp, searched: taken, disarmed: false, used: false, pieceTaken: taken };
}

/** Whether a blast can still do anything to this object. */
export function blastable(o: ObjectState): boolean {
  if (o.def.kind === "shrine") return false;
  if (o.def.kind === "trap") return !o.disarmed;
  return !o.searched;
}

/** One wand blast of `power` against an object. */
export function resolveBlast(o: ObjectState, power: number): BlastResult {
  const label = OBJECTS[o.def.kind].label.toLowerCase();
  if (o.def.kind === "trap") {
    o.disarmed = true;
    return {
      effects: [{ type: "disarm" }, { type: "puzzle", label: "Broke a hex" }],
      message: "Your blast shatters the hex-rune. The spikes sink, harmless.",
      tone: "success",
    };
  }
  const dealt = Math.min(o.hp, power);
  o.hp -= dealt;
  if (o.hp > 0) {
    return {
      effects: [{ type: "damage", amount: dealt }],
      message: `The ${label} cracks… (${o.hp} of ${o.maxHp} left). Something inside resists.`,
      tone: "magic",
    };
  }
  o.searched = true;
  const effects: BlastEffect[] = [{ type: "damage", amount: dealt }, { type: "break" }];
  if (o.def.pieceIndex !== undefined && !o.pieceTaken) {
    o.pieceTaken = true;
    effects.push({ type: "puzzle", label: `Broke open a ${label}` }, { type: "piece", index: o.def.pieceIndex });
    return { effects, message: `The ${label} bursts apart — a shard of the Relic tears free!`, tone: "success" };
  }
  return { effects, message: `The ${label} breaks open. Nothing but dust — a decoy.`, tone: "info" };
}
