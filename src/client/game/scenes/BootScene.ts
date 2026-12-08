import * as Phaser from "phaser";
import sheetUrl from "../../assets/0x72/dungeon-tileset-ii.png";
import { HEROES } from "../../data/heroes";
import { MONSTERS } from "../monsters";
import { generateTextures, SHEET_KEY } from "../textures";

/** Loads the sprite sheet, builds all textures and animations, then hands over to the dungeon scene. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  preload(): void {
    if (!this.textures.exists(SHEET_KEY)) this.load.image(SHEET_KEY, sheetUrl);
  }

  create(): void {
    generateTextures(this);
    for (const hero of HEROES) {
      for (const state of ["idle", "run"] as const) {
        const key = `${hero.sprite}-${state}`;
        if (this.anims.exists(key)) continue;
        this.anims.create({
          key,
          frames: [0, 1, 2, 3].map(f => ({ key: `${hero.sprite}-${state}-${f}` })),
          frameRate: state === "run" ? 11 : 7,
          repeat: -1,
        });
      }
    }
    for (const m of MONSTERS) {
      for (const state of ["idle", "run"] as const) {
        const key = `${m.key}-${state}`;
        if (this.anims.exists(key)) continue;
        this.anims.create({ key, frames: [0, 1, 2, 3].map(f => ({ key: `${key}-${f}` })), frameRate: 8, repeat: -1 });
      }
    }
    if (!this.anims.exists("spikes")) {
      this.anims.create({
        key: "spikes",
        frames: [0, 1, 2, 3, 3, 3, 2, 1, 0, 0, 0, 0].map(f => ({ key: `spikes-${f}` })),
        frameRate: 8,
        repeat: -1,
      });
    }
    this.scene.start("DungeonScene");
  }
}
