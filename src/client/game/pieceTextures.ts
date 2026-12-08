/**
 * Hand-off from React to Phaser: one canvas per Relic piece for the current hunt. The dungeon scene
 * registers them as textures `piece-<index>` so a freed piece shows its actual part of the picture.
 */
let canvases: HTMLCanvasElement[] = [];
export const setPieceCanvases = (c: HTMLCanvasElement[]) => (canvases = c);
export const getPieceCanvases = () => canvases;
