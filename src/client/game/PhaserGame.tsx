import * as Phaser from "phaser";
import { useEffect, useRef } from "react";
import { EventBus } from "./EventBus";
import { BootScene } from "./scenes/BootScene";
import { DungeonScene } from "./scenes/DungeonScene";

function isTypingTarget(el: EventTarget | null): boolean {
  return el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

/** Mounts a Phaser game inside a React-managed div and tears it down cleanly on unmount. */
export function PhaserGame({ wand, avatar }: { wand: number; avatar: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: "#040604",
      pixelArt: true,
      banner: false,
      audio: { noAudio: true },
      physics: { default: "arcade", arcade: { debug: false } },
      scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth || 800, height: parent.clientHeight || 560 },
      input: { keyboard: { capture: [32, 37, 38, 39, 40] } },
      scene: [BootScene, DungeonScene],
    });
    gameRef.current = game;
    game.registry.set("wand", wand);
    game.registry.set("avatar", avatar);
    if (import.meta.env.DEV) {
      // Dev-only handle for debugging and automated play-testing.
      (window as unknown as { __REDMORT__?: unknown }).__REDMORT__ = { game, EventBus };
    }

    // Don't steer the wizard (or swallow keys) while the player types in a text field.
    const setKeyboard = (enabled: boolean) => {
      const kb = game.input?.keyboard;
      if (kb) kb.enabled = enabled;
    };
    const onFocusIn = (e: FocusEvent) => setKeyboard(!isTypingTarget(e.target));
    const onFocusOut = () => setKeyboard(true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      game.destroy(true);
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // A wand bought mid-hunt is equipped at once; the next castle reads it from the registry.
    const game = gameRef.current;
    if (!game || game.registry.get("wand") === wand) return;
    game.registry.set("wand", wand);
    EventBus.emit("cmd:wand", { tier: wand });
  }, [wand]);

  useEffect(() => {
    // Takes effect on the next dungeon the scene builds.
    gameRef.current?.registry.set("avatar", avatar);
  }, [avatar]);

  return <div ref={containerRef} className="phaser-host" />;
}
