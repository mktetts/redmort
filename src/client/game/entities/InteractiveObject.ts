import * as Phaser from "phaser";
import { TILE_SIZE } from "../../data/dungeonConfig";
import { OBJECTS, type ObjectDef } from "../../data/objects";
import type { DungeonObject } from "../../types/game";
import { createObjectState, type ObjectState } from "../systems/WandSystem";

export const OBJECT_DEPTH = 10;

const center = (t: number) => t * TILE_SIZE + TILE_SIZE / 2;

/** Static body: a 26x22 footprint along the bottom of the object's tile. */
const BODY_W = 26;
const BODY_H = 22;

type ObjectSprite = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** A dungeon object with its sprite, health bar, overlays and runtime state. */
export class InteractiveObject {
  readonly state: ObjectState;
  readonly info: ObjectDef;
  readonly sprite: ObjectSprite;
  tx: number;
  ty: number;
  /** Sprites taller than a tile are bottom-aligned; this is sprite-centre → tile-centre. */
  private yShift: number;
  private underlay?: Phaser.GameObjects.Image;
  private pulse?: Phaser.Tweens.Tween;
  private hpBar?: Phaser.GameObjects.Graphics;

  constructor(
    private scene: Phaser.Scene,
    def: DungeonObject,
    group: Phaser.Physics.Arcade.StaticGroup,
    collected: readonly number[] = [],
    pieceHp: readonly number[] = [],
  ) {
    this.state = createObjectState(def, collected, pieceHp);
    this.info = OBJECTS[def.kind];
    this.tx = def.tx;
    this.ty = def.ty;
    const frameH = scene.textures.getFrame(def.kind === "trap" ? "spikes-0" : def.kind)?.height ?? TILE_SIZE;
    this.yShift = frameH / 2 - TILE_SIZE / 2;
    const x = center(def.tx);
    const y = center(def.ty) - this.yShift;

    if (this.info.blocking) {
      const img = group.create(x, y, def.kind) as Phaser.Physics.Arcade.Image;
      this.sprite = img;
      this.fitBody();
    } else {
      // Hex-rune spike trap: a pulsing rune under animated spikes.
      this.underlay = scene.add
        .image(x, y, "trap")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.7)
        .setDepth(OBJECT_DEPTH - 1);
      this.pulse = scene.tweens.add({ targets: this.underlay, alpha: 0.25, duration: 800, yoyo: true, repeat: -1 });
      const spikes = scene.add.sprite(x, y, "spikes-0");
      spikes.anims.play({ key: "spikes", startFrame: Math.floor(Math.random() * 8) });
      this.sprite = spikes;
    }
    this.sprite.setDepth(OBJECT_DEPTH);

    if (def.kind === "shrine") {
      // A shrine glows so it can be spotted from across the chamber.
      this.underlay = scene.add
        .image(x, y + 4, "glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x5ab8ff)
        .setScale(0.9)
        .setAlpha(0.6)
        .setDepth(OBJECT_DEPTH - 1);
      this.pulse = scene.tweens.add({ targets: this.underlay, alpha: 0.25, scale: 0.7, duration: 900, yoyo: true, repeat: -1 });
    }
    if (this.state.searched) this.showBroken(false);
  }

  private fitBody(): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.StaticBody | null;
    if (!body) return;
    const h = this.sprite.height;
    body.setSize(BODY_W, BODY_H).setOffset((this.sprite.width - BODY_W) / 2, h - BODY_H - 2);
  }

  /** Tile-centre position (used for interaction range and effects). */
  get x(): number {
    return this.sprite.x;
  }
  get y(): number {
    return this.sprite.y + this.yShift;
  }
  get id(): string {
    return this.state.def.id;
  }
  get kind() {
    return this.state.def.kind;
  }
  get roomId(): number {
    return this.state.def.roomId;
  }

  /** Whether the object can currently be focused / targeted. */
  get interactable(): boolean {
    if (this.kind === "trap") return !this.state.disarmed;
    if (this.kind === "shrine") return !this.state.used;
    return !this.state.searched;
  }

  /** Shake and update the health bar after a hit that didn't break it. */
  hit(): void {
    this.scene.tweens.add({ targets: this.sprite, x: this.sprite.x + 2, duration: 40, yoyo: true, repeat: 2 });
    this.drawHp();
  }

  private drawHp(): void {
    const s = this.state;
    if (s.searched || s.maxHp <= 1) {
      this.hpBar?.destroy();
      this.hpBar = undefined;
      return;
    }
    this.hpBar ??= this.scene.add.graphics().setDepth(OBJECT_DEPTH + 2);
    const g = this.hpBar;
    const w = 28;
    const x = this.x - w / 2;
    const y = this.y - this.sprite.height / 2 - this.yShift - 8;
    g.clear();
    g.fillStyle(0x000000, 0.75).fillRect(x - 1, y - 1, w + 2, 6);
    g.fillStyle(0xb3201f, 1).fillRect(x, y, w * (s.hp / s.maxHp), 4);
    g.lineStyle(1, 0xffe9a3, 0.6).strokeRect(x - 1, y - 1, w + 2, 6);
  }

  /** Broken open: chests gape, everything else darkens and cracks. */
  showBroken(animate = true): void {
    this.hpBar?.destroy();
    this.hpBar = undefined;
    if (this.kind === "chest") this.sprite.setTexture("chest-open");
    else this.sprite.setTint(0x6d625a);
    if (animate) this.scene.tweens.add({ targets: this.sprite, scaleY: 0.86, duration: 90, yoyo: true });
  }

  disarm(): void {
    this.pulse?.stop();
    this.underlay?.setTexture("trap-off").setAlpha(0.5).setBlendMode(Phaser.BlendModes.NORMAL);
    if (this.sprite instanceof Phaser.GameObjects.Sprite) this.sprite.anims.stop();
    this.sprite.setTexture("spikes-0").setAlpha(0.6);
  }

  /** Shrine drained: its glow dies. */
  drain(): void {
    this.state.used = true;
    this.pulse?.stop();
    this.underlay?.destroy();
    this.underlay = undefined;
    this.sprite.setTint(0x555566);
  }
}
