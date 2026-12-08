import * as Phaser from "phaser";
import type { HeroDef } from "../../data/heroes";

export const PLAYER_DEPTH = 30;

/** Vertical offset from sprite centre to the centre of the feet hitbox. Hero frames are 32x56. */
export const PLAYER_FEET_OFFSET = 21;

/** The player's hero: an arcade-physics sprite with idle/run cycles and a wand glow. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly speed = 155;
  private glow: Phaser.GameObjects.Image;
  private stunnedUntil = 0;
  private hero: HeroDef["sprite"];

  constructor(scene: Phaser.Scene, x: number, y: number, hero: HeroDef) {
    super(scene, x, y, `${hero.sprite}-idle-0`);
    this.hero = hero.sprite;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(PLAYER_DEPTH);
    const body = this.body as Phaser.Physics.Arcade.Body;
    // Small hitbox at the feet so the tall sprite can stand in front of walls.
    body.setSize(16, 10).setOffset(8, 44);
    body.setCollideWorldBounds(true);
    this.anims.play(`${this.hero}-idle`);

    this.glow = scene.add
      .image(x, y, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(Phaser.Display.Color.HexStringToColor(hero.aura).color)
      .setAlpha(0.5)
      .setScale(1.3)
      .setDepth(PLAYER_DEPTH - 1);
    scene.tweens.add({ targets: this.glow, alpha: 0.35, scale: 1.2, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }

  /** Feet position, used for tile lookups. */
  get feet(): Phaser.Math.Vector2 {
    const body = this.body as Phaser.Physics.Arcade.Body;
    return new Phaser.Math.Vector2(body.center.x, body.center.y);
  }

  stun(ms: number): void {
    this.stunnedUntil = this.scene.time.now + ms;
    this.setVelocity(0, 0);
  }

  drive(dx: number, dy: number): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.scene.time.now < this.stunnedUntil) {
      body.setVelocity(0, 0);
      this.anims.play(`${this.hero}-idle`, true);
      return;
    }
    const v = new Phaser.Math.Vector2(dx, dy);
    if (v.lengthSq() > 0) v.normalize().scale(this.speed);
    body.setVelocity(v.x, v.y);
    if (v.lengthSq() > 0) {
      if (dx !== 0) this.setFlipX(dx < 0);
      this.anims.play(`${this.hero}-run`, true);
    } else {
      this.anims.play(`${this.hero}-idle`, true);
    }
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.glow.setPosition(this.x + (this.flipX ? -8 : 8), this.y + 8);
  }

  override destroy(fromScene?: boolean): void {
    this.glow.destroy();
    super.destroy(fromScene);
  }
}
