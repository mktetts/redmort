import * as Phaser from "phaser";
import { TILE_SIZE } from "../../data/dungeonConfig";
import { PLAYER_MAX_HP, wandOf } from "../../../shared/economy";
import { TILE, type Dungeon, type MessageTone, type Point } from "../../types/game";
import { createRng } from "../dungeon/rng";
import { floodDistances } from "../dungeon/grid";
import { Enemy } from "../entities/Enemy";
import { InteractiveObject } from "../entities/InteractiveObject";
import { Player, PLAYER_FEET_OFFSET } from "../entities/Player";
import { heroFor } from "../../data/heroes";
import { EventBus } from "../EventBus";
import { monsterFor } from "../monsters";
import { getPieceCanvases } from "../pieceTextures";
import { buildTileIndices, COLLIDING_TILES, tileCenter, worldToTile } from "../systems/CollisionSystem";
import { blastable, resolveBlast, type BlastResult } from "../systems/WandSystem";
import { TILESET } from "../textures";

const FX_DEPTH = 40;
const INTERACT_RANGE = TILE_SIZE * 1.6;
/** Walking distance (tiles) at which the Relic sense first stirs. */
const SENSE_RANGE = 30;
/** Walking distance (tiles) from a shard at which its guards wake. */
const WAKE_RANGE = 8;
const TRAP_DAMAGE = 12;
const BITE_COOLDOWN = 900;
const BLAST_COLOR = 0x9fe07a;
const CAMERA_ZOOM = 1.6;

type MoveKeys = Record<"W" | "A" | "S" | "D" | "UP" | "DOWN" | "LEFT" | "RIGHT", Phaser.Input.Keyboard.Key>;

export class DungeonScene extends Phaser.Scene {
  private dungeon: Dungeon | null = null;
  private player: Player | null = null;
  private objects: InteractiveObject[] = [];
  private enemies: Phaser.Physics.Arcade.Group | null = null;
  private roomIndex = new Int16Array(0);
  private explored = new Uint8Array(0);
  private lastTile: Point = { x: -1, y: -1 };
  private lastSafeTile: Point = { x: 0, y: 0 };
  private focused: InteractiveObject | null = null;
  private focusRing: Phaser.GameObjects.Image | null = null;
  private keys: MoveKeys | null = null;
  private frozen = false;
  private dead = false;
  /** Walking distance (in tiles) from every floor tile to each shard's holder, by shard index. */
  private senseMaps = new Map<number, Int32Array>();
  private senseAt = 0;
  private lastSense = { index: null as number | null, strength: -1 };
  /** Walking distance from the hero to every tile, for monsters to follow. */
  private heroDist: Int32Array = new Int32Array(0);
  private blockedTiles = new Set<number>();
  /** Shards whose guards have already woken. */
  private woken = new Set<number>();
  private castReadyAt = 0;
  /** Guards don't wake in the first moments of a hunt (a shard may lie by the entrance). */
  private wakeAfter = 0;
  private trapReadyAt = 0;
  private touchMove = { x: 0, y: 0 };
  private hp = PLAYER_MAX_HP;
  private charge = 0;
  private maxCharge = 0;
  private power = 1;

  constructor() {
    super("DungeonScene");
  }

  init(data: { dungeon?: Dungeon }): void {
    this.dungeon = data?.dungeon ?? null;
    this.player = null;
    this.objects = [];
    this.enemies = null;
    this.focused = null;
    this.focusRing = null;
    this.keys = null;
    this.frozen = false;
    this.dead = false;
    this.castReadyAt = 0;
    this.trapReadyAt = 0;
    this.lastTile = { x: -1, y: -1 };
    this.touchMove = { x: 0, y: 0 };
    this.woken = new Set();
  }

  create(): void {
    const unsubscribe = [
      EventBus.on("dungeon:load", d => this.scene.restart({ dungeon: d })),
      EventBus.on("cmd:cast", () => this.blast()),
      EventBus.on("cmd:inspect", () => this.inspect()),
      EventBus.on("cmd:move", m => (this.touchMove = m)),
      EventBus.on("cmd:recharge", () => this.refill("Your wand drinks the XP you paid and hums with full charge.")),
      EventBus.on("cmd:wand", ({ tier }) => this.equipWand(tier, true)),
    ];
    // Scene restarts emit SHUTDOWN; destroying the whole game (leaving to the lobby) emits only DESTROY.
    // Unsubscribe on both, or a dead scene would keep receiving bus events.
    let unsubscribed = false;
    const cleanup = () => {
      if (unsubscribed) return;
      unsubscribed = true;
      unsubscribe.forEach(off => off());
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    this.cameras.main.setBackgroundColor("#040604");
    if (!this.dungeon) {
      EventBus.emit("scene:ready");
      return;
    }
    this.buildWorld(this.dungeon);
    EventBus.emit("dungeon:started", { seed: this.dungeon.seed });
  }

  // ───────────────────────────── World construction ─────────────────────────────

  private buildWorld(d: Dungeon): void {
    const rng = createRng(d.seed ^ 0x5bd1e995);
    const worldW = d.width * TILE_SIZE;
    const worldH = d.height * TILE_SIZE;

    const map = this.make.tilemap({ data: buildTileIndices(d, rng.next), tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage(TILESET.key, TILESET.key, TILE_SIZE, TILE_SIZE, 0, 0);
    if (!tileset) throw new Error("Tileset missing");
    const layer = map.createLayer(0, tileset, 0, 0);
    if (!layer) throw new Error("Tile layer missing");
    layer.setCollision(COLLIDING_TILES);

    // Room lookup + explored grid for the minimap.
    this.roomIndex = new Int16Array(d.width * d.height).fill(-1);
    for (const r of d.rooms) {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this.roomIndex[y * d.width + x] = r.id;
    }
    this.explored = new Uint8Array(d.width * d.height);

    this.addTorches(d, rng.next);

    // This hunt's piece pictures (replaced on every new hunt).
    getPieceCanvases().forEach((canvas, i) => {
      const key = `piece-${i}`;
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, canvas);
    });

    // Objects
    const group = this.physics.add.staticGroup();
    this.objects = d.objects.map(o => new InteractiveObject(this, o, group, d.collected, d.pieceHp));
    this.blockedTiles = new Set(this.objects.filter(o => o.info.blocking).map(o => o.ty * d.width + o.tx));
    this.senseMaps = new Map();
    for (const o of d.objects) {
      if (o.pieceIndex !== undefined) this.senseMaps.set(o.pieceIndex, floodDistances(d, { x: o.tx, y: o.ty }));
    }
    this.lastSense = { index: null, strength: -1 };
    // Guards of shards already found on an earlier visit stay asleep.
    for (const i of d.collected) this.woken.add(i);

    // Player
    const start = tileCenter(d.start);
    const hero = heroFor((this.registry.get("avatar") as number | undefined) ?? 0);
    this.player = new Player(this, start.x, start.y - PLAYER_FEET_OFFSET, hero);
    this.lastSafeTile = { ...d.start };
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.physics.add.collider(this.player, layer);
    this.physics.add.collider(this.player, group);

    // Guards
    this.enemies = this.physics.add.group();
    this.physics.add.collider(this.enemies, layer);
    this.physics.add.collider(this.enemies, group);
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.bitten(e as Enemy));

    this.hp = PLAYER_MAX_HP;
    this.wakeAfter = this.time.now + 2500;
    this.equipWand((this.registry.get("wand") as number | undefined) ?? 0, false);

    // Camera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, worldH);
    this.fitZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitZoom, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.fitZoom, this));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.fadeIn(600, 7, 5, 12);

    // Focus indicator
    this.focusRing = this.add.image(0, 0, "focus-ring").setDepth(FX_DEPTH - 1).setVisible(false);
    this.tweens.add({ targets: this.focusRing, angle: 360, duration: 6000, repeat: -1 });
    this.tweens.add({ targets: this.focusRing, scale: 1.12, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });

    // Input
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as MoveKeys;
      kb.on("keydown-SPACE", () => this.blast());
      kb.on("keydown-E", () => this.inspect());
    }

    // Entrance effect
    this.burst(start.x, start.y, 0x9fe07a, 26);
    const left = d.pieces.length - d.collected.length;
    this.say(
      d.collected.length
        ? `You return to the castle. ${left} shard${left === 1 ? "" : "s"} of the Relic still hide${left === 1 ? "s" : ""} within…`
        : `You step into the castle's forgotten halls. The Relic lies shattered into ${d.pieces.length} shards somewhere within…`,
      "magic",
    );
  }

  private equipWand(tier: number, announce: boolean): void {
    const w = wandOf(tier);
    this.maxCharge = w.charges;
    this.power = w.power;
    this.charge = w.charges;
    this.emitStatus();
    if (announce) {
      if (this.player) this.burst(this.player.x, this.player.y, BLAST_COLOR, 24);
      this.say(`You take up the ${w.name}: ${w.charges} charges, ${w.power} damage a blast.`, "success");
    }
  }

  private emitStatus(): void {
    EventBus.emit("hero:status", {
      hp: Math.max(0, this.hp),
      maxHp: PLAYER_MAX_HP,
      charge: this.charge,
      maxCharge: this.maxCharge,
      power: this.power,
    });
  }

  /** Zoom out a little on small viewports (phones) so the player sees enough of the dungeon. */
  private fitZoom(): void {
    const cam = this.cameras.main;
    const short = Math.min(this.scale.width, this.scale.height);
    cam.setZoom(Phaser.Math.Clamp(short / 360, 1.05, CAMERA_ZOOM));
  }


  private addTorches(d: Dungeon, rand: () => number): void {
    for (const r of d.rooms) {
      const wallY = r.y - 1;
      const xs: number[] = [];
      for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
        if (d.tiles[wallY * d.width + x] === TILE.WALL) xs.push(x);
      }
      if (xs.length === 0) continue;
      const picks = new Set([xs[Math.floor(rand() * xs.length)]!, xs[Math.floor(rand() * xs.length)]!]);
      for (const x of picks) {
        const px = x * TILE_SIZE + TILE_SIZE / 2;
        const py = wallY * TILE_SIZE + 18;
        this.add.image(px, py, "torch").setDepth(5);
        const glow = this.add
          .image(px, py + 6, "glow")
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0xff9a3c)
          .setAlpha(0.45)
          .setScale(1.1)
          .setDepth(6);
        this.tweens.add({
          targets: glow,
          alpha: { from: 0.32, to: 0.5 },
          scale: { from: 1.0, to: 1.15 },
          duration: 180 + rand() * 220,
          yoyo: true,
          repeat: -1,
        });
      }
    }
  }


  // ───────────────────────────── Game loop ─────────────────────────────

  override update(): void {
    const d = this.dungeon;
    const p = this.player;
    if (!d || !p || !p.body) return;

    if (this.frozen || this.dead) {
      p.drive(0, 0);
      this.enemies?.getChildren().forEach(e => (e as Enemy).steer((e as Enemy).feet.x, (e as Enemy).feet.y));
      return;
    }
    const k = this.keys;
    let dx = 0;
    let dy = 0;
    if (k) {
      dx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      dy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    }
    if (dx === 0 && dy === 0 && Math.hypot(this.touchMove.x, this.touchMove.y) > 0.25) {
      dx = this.touchMove.x;
      dy = this.touchMove.y;
    }
    p.drive(dx, dy);

    const feet = p.feet;
    const tile = worldToTile(feet.x, feet.y);
    if (tile.x !== this.lastTile.x || tile.y !== this.lastTile.y) {
      this.lastTile = tile;
      this.markExplored(d, tile);
      this.heroDist = floodDistances(d, tile, this.blockedTiles);
      EventBus.emit("player:moved", { tx: tile.x, ty: tile.y, explored: this.explored });
      this.checkTraps(tile);
    }
    this.updateFocus(feet);
    this.chase(d, feet);
    if (this.time.now >= this.senseAt) {
      this.senseAt = this.time.now + 120;
      this.updateSense(tile);
    }
  }

  /** Feel for the nearest shard still hidden, and wake the guards of any shard the hero comes near. */
  private updateSense(tile: Point): void {
    const d = this.dungeon;
    if (!d) return;
    const at = tile.y * d.width + tile.x;
    let index: number | null = null;
    let best = Infinity;
    for (const o of this.objects) {
      const i = o.state.def.pieceIndex;
      if (i === undefined || o.state.pieceTaken) continue;
      const dist = this.senseMaps.get(i)?.[at] ?? -1;
      if (dist < 0) continue;
      if (dist <= WAKE_RANGE && !this.woken.has(i) && this.time.now >= this.wakeAfter) this.wakeGuards(o, i);
      if (dist < best) {
        best = dist;
        index = i;
      }
    }
    const strength = index === null ? 0 : Math.max(0, 1 - best / SENSE_RANGE) ** 1.6;
    if (index === this.lastSense.index && Math.abs(strength - this.lastSense.strength) < 0.005) return;
    this.lastSense = { index, strength };
    EventBus.emit("sense:changed", { index, strength });
  }

  // ───────────────────────────── Guards ─────────────────────────────

  private piecesHeld(): number {
    return this.objects.filter(o => o.state.def.pieceIndex !== undefined && o.state.pieceTaken).length;
  }

  /** Raise the shard's guards on floor tiles around its holder, out of the hero's reach. */
  private wakeGuards(holder: InteractiveObject, index: number): void {
    const d = this.dungeon;
    const p = this.player;
    this.woken.add(index);
    const count = d?.guards[index] ?? 0;
    if (!d || !p || count <= 0) return;
    const def = monsterFor(this.piecesHeld(), d.pieces.length);
    const hero = worldToTile(p.feet.x, p.feet.y);
    const spots: Point[] = [];
    for (let y = holder.ty - 4; y <= holder.ty + 4; y++)
      for (let x = holder.tx - 4; x <= holder.tx + 4; x++) {
        const t = d.tiles[y * d.width + x];
        if ((t !== TILE.ROOM && t !== TILE.CORRIDOR) || this.blockedTiles.has(y * d.width + x)) continue;
        if (Math.abs(x - hero.x) + Math.abs(y - hero.y) < 3) continue;
        spots.push({ x, y });
      }
    Phaser.Utils.Array.Shuffle(spots);
    for (let i = 0; i < count; i++) {
      const t = spots[i % Math.max(1, spots.length)] ?? { x: holder.tx, y: holder.ty + 1 };
      const c = tileCenter(t);
      const e = new Enemy(this, c.x, c.y - 8, def, en => this.strike(en));
      this.enemies?.add(e);
      this.burst(c.x, c.y, 0xb3201f, 14);
    }
    this.cameras.main.shake(160, 0.004);
    this.say(
      count === 1
        ? `A ${def.name} guarding this shard lurches toward you! Click or tap it to strike.`
        : `${count} ${def.name}s guarding this shard lurch toward you! Click or tap them to strike.`,
      "danger",
    );
    EventBus.emit("guards:woke", { count, name: def.name });
  }

  /** Monsters follow the walking-distance map downhill to the hero (so they go round walls). */
  private chase(d: Dungeon, feet: Phaser.Math.Vector2): void {
    const dist = this.heroDist;
    if (!this.enemies || dist.length === 0) return;
    for (const child of this.enemies.getChildren()) {
      const e = child as Enemy;
      if (!e.alive) continue;
      const f = e.feet;
      const t = worldToTile(f.x, f.y);
      const here = dist[t.y * d.width + t.x] ?? -1;
      if (here <= 1) {
        e.steer(feet.x, feet.y);
        continue;
      }
      let next: Point | null = null;
      let best = here;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const v = dist[(t.y + oy) * d.width + t.x + ox] ?? -1;
        if (v >= 0 && v < best) {
          best = v;
          next = { x: t.x + ox, y: t.y + oy };
        }
      }
      const c = next ? tileCenter(next) : feet;
      e.steer(c.x, c.y);
    }
  }

  /** A click on a monster. Clicks are free — no wand charge. */
  private strike(e: Enemy): void {
    if (this.dead || this.frozen || !e.alive) return;
    this.burst(e.x, e.y, BLAST_COLOR, 10);
    if (e.takeHit()) {
      this.burst(e.x, e.y, 0xb3201f, 22);
      this.say(`You strike down the ${e.def.name}!`, "success");
      EventBus.emit("enemy:killed", { name: e.def.name });
      EventBus.emit("puzzle:solved", { label: `Slew a ${e.def.name.toLowerCase()}` });
    }
  }

  private bitten(e: Enemy): void {
    if (this.dead || this.frozen || !e.alive || this.time.now < e.biteReadyAt || !this.player) return;
    e.biteReadyAt = this.time.now + BITE_COOLDOWN;
    // Knock the hero back a little.
    const away = new Phaser.Math.Vector2(this.player.x - e.x, this.player.y - e.y).normalize().scale(160);
    (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(away.x, away.y);
    this.player.stun(140);
    this.hurt(e.def.damage, `The ${e.def.name} bites you`);
  }

  private hurt(amount: number, cause: string): void {
    if (this.dead || !this.player) return;
    this.hp -= amount;
    // A small shake; the HUD pulses a red edge (no full-screen flash, which would blind the player mid-fight).
    this.cameras.main.shake(120, 0.005);
    this.player.setTint(0xff6a6a);
    this.time.delayedCall(160, () => this.player?.clearTint());
    this.emitStatus();
    if (this.hp > 0) {
      this.say(`${cause}! (−${amount} health)`, "danger");
      return;
    }
    this.die(cause);
  }

  private die(cause: string): void {
    const p = this.player;
    if (!p) return;
    this.dead = true;
    this.focusRing?.setVisible(false);
    this.say(`${cause}… and you fall. The Relic hunt is lost.`, "danger");
    this.cameras.main.shake(400, 0.01);
    this.tweens.add({ targets: p, angle: p.flipX ? -90 : 90, alpha: 0.5, duration: 600, ease: "Quad.in" });
    this.time.delayedCall(1100, () => EventBus.emit("player:died"));
  }

  private markExplored(d: Dungeon, t: Point): void {
    const roomId = this.roomIndex[t.y * d.width + t.x] ?? -1;
    const room = roomId >= 0 ? d.rooms[roomId] : undefined;
    const mark = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = Math.max(0, y0); y <= Math.min(d.height - 1, y1); y++)
        for (let x = Math.max(0, x0); x <= Math.min(d.width - 1, x1); x++) this.explored[y * d.width + x] = 1;
    };
    if (room) mark(room.x - 1, room.y - 1, room.x + room.w, room.y + room.h);
    else mark(t.x - 2, t.y - 2, t.x + 2, t.y + 2);
  }


  private checkTraps(tile: Point): void {
    const trap = this.objects.find(o => o.kind === "trap" && !o.state.disarmed && o.tx === tile.x && o.ty === tile.y);
    if (!trap) {
      this.lastSafeTile = tile;
      return;
    }
    if (this.time.now < this.trapReadyAt || !this.player) return;
    this.trapReadyAt = this.time.now + 600;
    const back = tileCenter(this.lastSafeTile);
    this.burst(trap.x, trap.y, 0xff467f, 30);
    this.cameras.main.shake(260, 0.012);
    this.player.setPosition(back.x, back.y - PLAYER_FEET_OFFSET);
    (this.player.body as Phaser.Physics.Arcade.Body).reset(back.x, back.y - PLAYER_FEET_OFFSET);
    this.player.stun(650);
    this.lastTile = { x: -1, y: -1 };
    EventBus.emit("trap:triggered");
    this.hurt(TRAP_DAMAGE, "The hex spikes erupt and hurl you back — blast the rune to break it");
  }

  private updateFocus(feet: Phaser.Math.Vector2): void {
    let best: InteractiveObject | null = null;
    let bestD = INTERACT_RANGE;
    for (const o of this.objects) {
      if (!o.interactable) continue;
      const dist = Phaser.Math.Distance.Between(feet.x, feet.y, o.x, o.y);
      if (dist < bestD) {
        bestD = dist;
        best = o;
      }
    }
    if (best === this.focused) return;
    this.focused = best;
    if (this.focusRing) {
      this.focusRing.setVisible(!!best);
      if (best) this.focusRing.setPosition(best.x, best.y);
    }
    EventBus.emit("focus:changed", best ? { objectId: best.id, name: best.info.label, description: this.describe(best) } : null);
  }

  // ───────────────────────────── Interaction ─────────────────────────────

  private describe(o: InteractiveObject): string {
    const s = o.state;
    if (o.kind === "shrine") return s.used ? "Drained. Its magic is spent." : o.info.description;
    if (o.kind !== "trap" && s.hp < s.maxHp) return `Cracked and splintering — ${s.hp} of ${s.maxHp} left. Keep blasting!`;
    return o.info.description;
  }

  private inspect(): void {
    if (!this.dungeon || this.frozen || this.dead) return;
    const o = this.focused;
    if (!o) {
      this.say("There is nothing within reach. Walk up to an object.", "info");
      return;
    }
    if (o.kind === "shrine") {
      this.useShrine(o);
      return;
    }
    this.say(`${o.info.label}: ${this.describe(o)}`, "info");
  }

  private useShrine(o: InteractiveObject): void {
    if (o.state.used) return;
    o.drain();
    this.burst(o.x, o.y, 0x5ab8ff, 36);
    this.focused = null;
    this.refill("The shrine's light pours into your wand. Fully charged!");
  }

  private refill(message: string): void {
    this.charge = this.maxCharge;
    if (this.player) this.burst(this.player.x, this.player.y, 0x5ab8ff, 24);
    this.emitStatus();
    this.say(message, "success");
  }

  /** One wand blast at the object in reach. Each blast costs a charge. */
  private blast(): void {
    const d = this.dungeon;
    const p = this.player;
    if (!d || !p || this.frozen || this.dead || this.time.now < this.castReadyAt) return;
    this.castReadyAt = this.time.now + 320;
    const target = this.focused;
    if (target?.kind === "shrine") {
      this.useShrine(target);
      return;
    }
    if (!target || !blastable(target.state)) {
      this.say("Nothing within reach to blast. Walk up to an object.", "info");
      return;
    }
    if (this.charge <= 0) {
      this.say("Your wand is drained! Find a glowing charging shrine, or recharge it with XP.", "warn");
      EventBus.emit("wand:blast", { hit: false });
      return;
    }
    this.charge -= 1;
    this.emitStatus();
    const wand = new Phaser.Math.Vector2(p.x + (p.flipX ? -10 : 10), p.y + 6);
    const result = resolveBlast(target.state, this.power);
    this.projectile(wand, target, BLAST_COLOR, () => this.land(target, result));
    this.say(result.message, result.tone);
    EventBus.emit("wand:blast", { hit: true });
    if (this.charge === 0) this.time.delayedCall(700, () => this.say("That was your last charge. Seek a shrine or recharge with XP.", "warn"));
  }

  /** The blast lands: visuals, then gameplay events. */
  private land(o: InteractiveObject, r: BlastResult): void {
    for (const e of r.effects) {
      if (e.type === "damage") o.hit();
      if (e.type === "break") o.showBroken();
      if (e.type === "disarm") o.disarm();
      if (e.type === "puzzle") EventBus.emit("puzzle:solved", { label: e.label });
      if (e.type === "piece") this.freePiece(o, e.index);
    }
    this.focused = null; // refresh focus label/description
  }

  /**
   * The piece's own picture (texture `piece-<i>`, made by the React side from the Relic) rises out of
   * its holder in a burst of green fire, spins, then streaks into the hero.
   */
  private freePiece(o: InteractiveObject, index: number): void {
    const p = this.player;
    if (!p) return;
    this.frozen = true;
    this.focusRing?.setVisible(false);
    const key = this.textures.exists(`piece-${index}`) ? `piece-${index}` : "relic";
    const aura = this.add
      .image(o.x, o.y - 8, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x9fe07a)
      .setDepth(FX_DEPTH)
      .setScale(0.2)
      .setAlpha(0.9);
    const shard = this.add.image(o.x, o.y - 8, key).setDepth(FX_DEPTH + 1).setScale(0.1).setAlpha(0);
    const size = 30 / Math.max(shard.width, shard.height);
    this.burst(o.x, o.y - 8, 0x9fe07a, 30);
    this.cameras.main.shake(180, 0.004);
    this.tweens.add({ targets: aura, scale: 1.8, alpha: 0.45, duration: 700, ease: "Cubic.out" });
    this.tweens.chain({
      targets: shard,
      tweens: [
        { y: o.y - 40, scale: size * 1.6, alpha: 1, angle: 360, duration: 750, ease: "Back.out" },
        { scale: size * 1.8, duration: 260, yoyo: true, ease: "Sine.inOut" },
        {
          x: { getEnd: () => p.x },
          y: { getEnd: () => p.y },
          scale: size * 0.4,
          alpha: 0.6,
          duration: 380,
          ease: "Quad.in",
          onComplete: () => {
            this.burst(p.x, p.y, 0x9fe07a, 22);
            this.tweens.add({ targets: aura, alpha: 0, duration: 400, onComplete: () => aura.destroy() });
            shard.destroy();
            this.frozen = false;
            EventBus.emit("piece:found", { index });
          },
        },
      ],
    });
  }


  // ───────────────────────────── FX helpers ─────────────────────────────

  private say(text: string, tone: MessageTone): void {
    EventBus.emit("game:message", { text, tone });
  }

  private burst(x: number, y: number, tint: number, count: number): void {
    const e = this.add.particles(x, y, "spark", {
      speed: { min: 30, max: 130 },
      lifespan: { min: 300, max: 700 },
      scale: { start: 1.2, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });
    e.setDepth(FX_DEPTH);
    e.explode(count);
    this.time.delayedCall(900, () => e.destroy());
  }

  private projectile(from: Phaser.Math.Vector2, to: InteractiveObject, tint: number, onHit: () => void): void {
    const orb = this.add
      .image(from.x, from.y, "spark")
      .setTint(tint)
      .setScale(2.4)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(FX_DEPTH);
    const trail = this.add.particles(0, 0, "spark", {
      follow: orb,
      speed: 10,
      lifespan: 260,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.8, end: 0 },
      tint,
      blendMode: Phaser.BlendModes.ADD,
      frequency: 12,
    });
    trail.setDepth(FX_DEPTH);
    this.tweens.add({
      targets: orb,
      x: to.x,
      y: to.y,
      duration: 170,
      ease: "Quad.in",
      onComplete: () => {
        orb.destroy();
        trail.stop();
        this.time.delayedCall(300, () => trail.destroy());
        this.burst(to.x, to.y, tint, 22);
        onHit();
      },
    });
  }
}
