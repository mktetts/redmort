/** Dynamic import of the Phaser game, so the lobby and feed card load without the engine. */
export const loadPhaser = () => import("./PhaserGame");
