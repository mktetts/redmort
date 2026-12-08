import { useEffect, useRef } from "react";
import { EventBus } from "../../game/EventBus";
import { TILE, type Dungeon } from "../../types/game";

const SCALE = 4;

/** Canvas minimap with fog of war. Listens to the player position directly to avoid re-rendering React. */
export function Minimap({ dungeon }: { dungeon: Dungeon | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ tx: number; ty: number; explored: Uint8Array } | null>(null);

  useEffect(() => {
    last.current = null;
  }, [dungeon]);

  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      ctx.fillStyle = "#040604";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (!dungeon) return;
      const pos = last.current;
      const { width: W, height: H, tiles } = dungeon;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (!pos?.explored[i]) continue;
          const t = tiles[i];
          if (t === TILE.ROOM) ctx.fillStyle = "#3c5a34";
          else if (t === TILE.CORRIDOR) ctx.fillStyle = "#2c4428";
          else ctx.fillStyle = "#0a0f0a";
          ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
        }
      }
      // Entrance
      ctx.fillStyle = "#9fe07a";
      ctx.fillRect(dungeon.start.x * SCALE, dungeon.start.y * SCALE, SCALE, SCALE);
      if (pos) {
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "#e2453a";
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(pos.tx * SCALE + SCALE / 2, pos.ty * SCALE + SCALE / 2, SCALE * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    };
    draw();
    return EventBus.on("player:moved", p => {
      last.current = p;
      draw();
    });
  }, [dungeon]);

  const w = (dungeon?.width ?? 58) * SCALE;
  const h = (dungeon?.height ?? 42) * SCALE;
  return (
    <section className="panel minimap" aria-label="Minimap">
      <h2 className="panel-title">Castle Map</h2>
      <canvas ref={canvasRef} width={w} height={h} className="minimap-canvas" />
      <div className="map-legend">
        <span>
          <i className="dot you" /> You
        </span>
        <span>
          <i className="dot entry" /> Entrance
        </span>
      </div>
    </section>
  );
}
