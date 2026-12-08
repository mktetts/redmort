import { useEffect, useRef, useState, type PointerEvent } from "react";
import { EventBus } from "../../game/EventBus";

const RADIUS = 46;

/** On-screen joystick plus Blast / Use buttons for touch devices. (Tap monsters to strike them.) */
export function TouchControls() {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (e: PointerEvent) => {
    const base = baseRef.current;
    if (!base) return;
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    EventBus.emit("cmd:move", { x: dx / RADIUS, y: dy / RADIUS });
  };
  const release = () => {
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    EventBus.emit("cmd:move", { x: 0, y: 0 });
  };

  // Never leave the wizard walking if the controls unmount mid-drag.
  useEffect(() => () => EventBus.emit("cmd:move", { x: 0, y: 0 }), []);

  return (
    <div className="touch-controls">
      <div
        ref={baseRef}
        className="joystick"
        onPointerDown={e => {
          pointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          update(e);
        }}
        onPointerMove={e => pointerId.current === e.pointerId && update(e)}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="touch-actions">
        <button className="touch-btn inspect" onPointerDown={() => EventBus.emit("cmd:inspect")} aria-label="Inspect or use">
          👁
        </button>
        <button
          className="touch-btn cast"
          style={{ color: "#9fe07a", borderColor: "#9fe07a" }}
          onPointerDown={() => EventBus.emit("cmd:cast")}
          aria-label="Blast with your wand"
        >
          <span className="tb-glyph">⚡</span>
          <span className="tb-label">Blast</span>
        </button>
      </div>
    </div>
  );
}
