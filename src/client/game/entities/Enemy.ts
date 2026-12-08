import * as Phaser from "phaser";
import type { MonsterDef } from "../monsters";

export const ENEMY_DEPTH = 29;

/** A guard monster: chases the hero, bites on contact, and dies to clicks. */
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  readonly maxHp: number;
  /** Next time (scene ms) it may bite again. */
  biteReadyAt = 0;
  private bar: Phaser.GameObjects.Graphics;
  private dying = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly def: MonsterDef,
    onClick: (e: Enemy) => void,
  ) {
    super(scene, x, y, `${def.key}-idle-0`);
    this.hp = def.hp;
    this.maxHp = def.hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(ENEMY_DEPTH);
    const body = this.body as Phaser.Physics.Arcade.Body;
    // Feet hitbox, like the hero's, so monsters slide along walls instead of snagging their heads.
    body.setSize(18, 12).setOffset(7, this.height - 14);
    body.setCollideWorldBounds(true);
    this.anims.play(`${def.key}-run`);
    // A generous click target: the sprite plus a margin, so fast monsters are still easy to hit.
    this.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-8, -8, this.width + 16, this.height + 16),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => onClick(this));
    this.bar = scene.add.graphics().setDepth(ENEMY_DEPTH + 1);
    this.drawBar();

    // Rise out of the floor.
    this.setAlpha(0).setScale(0.4);
    scene.tweens.add({ targets: this, alpha: 1, scale: 1, duration: 380, ease: "Back.out" });
  }

  get alive(): boolean {
    return !this.dying && this.active;
  }

  /** Feet position, used for tile lookups. */
  get feet(): Phaser.Math.Vector2 {
    const b = this.body as Phaser.Physics.Arcade.Body;
    return new Phaser.Math.Vector2(b.center.x, b.center.y);
  }

  /** Walk toward a point (world px). */
  steer(tx: number, ty: number): void {
    if (!this.alive) return;
    const f = this.feet;
    const v = new Phaser.Math.Vector2(tx - f.x, ty - f.y);
    if (v.lengthSq() > 4) v.normalize().scale(this.def.speed);
    else v.set(0, 0);
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(v.x, v.y);
    if (Math.abs(v.x) > 1) this.setFlipX(v.x < 0);
  }

  /** One hit. Returns true if it died. */
  takeHit(): boolean {
    if (!this.alive) return false;
    this.hp -= 1;
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.active && this.clearTint());
    if (this.hp > 0) {
      this.drawBar();
      return false;
    }
    this.dying = true;
    this.disableInteractive();
    (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0).enable = false;
    this.bar.destroy();
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleY: 0.2,
      angle: this.flipX ? -40 : 40,
      duration: 260,
      onComplete: () => this.destroy(),
    });
    return true;
  }

  private drawBar(): void {
    const g = this.bar;
    g.clear();
    if (this.maxHp <= 1) return;
    const w = 22;
    g.fillStyle(0x000000, 0.7).fillRect(-w / 2 - 1, -1, w + 2, 5);
    g.fillStyle(0xff5a4a, 1).fillRect(-w / 2, 0, w * (this.hp / this.maxHp), 3);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.bar.active) this.bar.setPosition(this.x, this.y - this.height / 2 - 6);
  }

  override destroy(fromScene?: boolean): void {
    if (this.bar.active) this.bar.destroy();
    super.destroy(fromScene);
  }
}
