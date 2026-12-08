import { useEffect, useRef, useState } from "react";
import { EventBus } from "../../game/EventBus";

const MUTE_KEY = "redmort:sense-muted";
const W = 220;
const H = 46;

/** Words for how hard the sense is pulling. */
function reading(s: number, none: boolean): string {
  if (none) return "Silent — every shard is found";
  if (s <= 0.01) return "Silent… wander the halls";
  if (s < 0.2) return "A faint stirring";
  if (s < 0.45) return "Growing stronger";
  if (s < 0.72) return "Strong — it's near";
  if (s < 0.9) return "Very close!";
  return "Right here — search these objects!";
}

/** Mix two #rrggbb colours. */
function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i]! - v) * t)).join(",")})`;
}

/**
 * The Relic sense: like a Geiger counter for cursed shards. Sine waves quicken and swell, and the
 * clicks speed up, as the hero walks (by real path, not through walls) toward the nearest hidden shard.
 * It never says which object — the hunter still has to search the chamber with spells.
 */
export function RelicSense({ paused, compact }: { paused: boolean; compact?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(0); // strength reported by the scene
  const shown = useRef(0); // eased strength being drawn
  const pausedRef = useRef(paused);
  const mutedRef = useRef(false);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === "1");
  const [label, setLabel] = useState(reading(0, false));
  const [hot, setHot] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
    mutedRef.current = muted;
  }, [paused, muted]);

  useEffect(
    () =>
      EventBus.on("sense:changed", ({ index, strength }) => {
        target.current = strength;
        setLabel(reading(strength, index === null));
        setHot(strength >= 0.72);
      }),
    [],
  );

  // Waves + beeps in one animation loop.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    ctx.scale(dpr, dpr);
    let audio: AudioContext | null = null;
    let raf = 0;
    let last = performance.now();
    let phase = 0;
    let nextBeep = 0;

    const beep = (s: number) => {
      try {
        audio ??= new AudioContext();
        if (audio.state === "suspended") void audio.resume();
        const t = audio.currentTime;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "square";
        osc.frequency.value = 520 + s * 900;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.035 + s * 0.04, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + 0.06);
      } catch {
        /* audio unavailable: the waves still work */
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      shown.current += (target.current - shown.current) * Math.min(1, dt * 5);
      const s = shown.current;
      phase += dt * (2 + s * 16);

      ctx.clearRect(0, 0, W, H);
      // Faint grid like an old instrument's dial.
      ctx.strokeStyle = "rgba(159, 224, 122, 0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, H / 2 + 0.5);
      ctx.lineTo(W, H / 2 + 0.5);
      ctx.stroke();

      const cycles = 1.2 + s * 11; // waves across the dial
      const amp = (H / 2 - 3) * (0.08 + s * 0.88);
      const color = s < 0.72 ? mix("#3f6a33", "#b6ff8c", s / 0.72) : mix("#b6ff8c", "#ff5a4a", (s - 0.72) / 0.28);
      const layers = [
        { k: 1, a: 1, w: 2.2, alpha: 1 },
        { k: 1.9, a: 0.45, w: 1.2, alpha: 0.55 },
        { k: 0.55, a: 0.3, w: 1, alpha: 0.35 },
      ];
      ctx.shadowColor = color;
      ctx.shadowBlur = 4 + s * 12;
      for (const l of layers) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = l.alpha;
        ctx.lineWidth = l.w;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 2) {
          const u = x / W;
          const envelope = Math.sin(Math.PI * u) ** 0.6; // calm at the edges
          // A little static when the trail is cold.
          const noise = (1 - s) * Math.sin(x * 1.7 + phase * 7) * 1.2;
          const y = H / 2 + Math.sin(u * Math.PI * 2 * cycles * l.k - phase * l.k) * amp * l.a * envelope + noise;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      // Geiger clicks: from one every ~1.5 s at the edge of range to a rapid chatter beside the shard.
      if (!pausedRef.current && !mutedRef.current && target.current > 0.02 && !document.hidden) {
        if (now >= nextBeep) {
          beep(target.current);
          nextBeep = now + 1500 - 1410 * target.current ** 0.8;
        }
      } else {
        nextBeep = now + 200;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      void audio?.close();
    };
  }, []);

  const toggle = () => {
    setMuted(m => {
      localStorage.setItem(MUTE_KEY, m ? "0" : "1");
      return !m;
    });
  };

  return (
    <div className={`hud-chip sense ${hot ? "hot" : ""} ${compact ? "compact" : ""}`} aria-live="polite">
      <div className="sense-head">
        <span className="hud-label">Relic sense</span>
        <button className="sense-mute" onClick={toggle} aria-label={muted ? "Unmute the sense" : "Mute the sense"} title={muted ? "Unmute" : "Mute"}>
          {muted ? "🔇" : "🔊"}
        </button>
      </div>
      <canvas ref={canvas} className="sense-wave" style={{ width: W, height: H }} aria-hidden="true" />
      <div className="sense-reading">{label}</div>
    </div>
  );
}
