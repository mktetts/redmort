import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { MAX_DRAWING_CHARS, MAX_TITLE_CHARS, PICTURE_SIZE } from "../../../shared/relic";
import { BOUNTY_MAX, BOUNTY_MIN, GUARD_PRICE, GUARDS_MAX, xpBalance } from "../../../shared/economy";
import { forgeRelic, useHunts } from "../../services/hunts";
import { WandShop } from "./WandShop";

const COLORS = ["#1b0d06", "#7a0d0a", "#c0262b", "#e0782a", "#f2c94c", "#3f8f3a", "#9fe07a", "#2b5fa8", "#6b3fa0", "#f4ead2"];
/** Brush radii in picture pixels (the saved picture is PICTURE_SIZE square). */
const SIZES = [2, 4, 8, 14];
const PAPER = "#e9d6a8";
/** Drawn at 3x for crisp lines on the big canvas; exported at PICTURE_SIZE. */
const RES = PICTURE_SIZE * 3;
const SCALE = RES / PICTURE_SIZE;

function paper(ctx: CanvasRenderingContext2D) {
  const g = ctx.createRadialGradient(RES / 2, RES / 2, RES * 0.1, RES / 2, RES / 2, RES * 0.75);
  g.addColorStop(0, "#f2e2ba");
  g.addColorStop(0.7, PAPER);
  g.addColorStop(1, "#c8a66a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, RES, RES);
}

interface Props {
  /** XP earned in play (the wallet adds what was received and subtracts what was spent). */
  earnedXp: number;
  onClose: () => void;
  onForged: () => void;
}

/** Draw a picture, name it, and seal it in the castle as a Relic for other players to hunt. */
export function DrawRelicModal({ earnedXp, onClose, onForged }: Props) {
  const { wallet } = useHunts();
  const balance = xpBalance(earnedXp, wallet);
  const [step, setStep] = useState<"draw" | "stake">("draw");
  const [bounty, setBounty] = useState(50);
  const [guards, setGuards] = useState(4);
  const cost = bounty + guards * GUARD_PRICE;
  const affordable = cost <= balance;
  const [picture, setPicture] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState(COLORS[2]!);
  const [size, setSize] = useState(SIZES[2]!);
  const [eraser, setEraser] = useState(false);
  const [title, setTitle] = useState("");
  const [strokes, setStrokes] = useState(0);
  const [undos, setUndos] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const history = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);

  const ctx = () => canvas.current!.getContext("2d")!;
  // Lay down the blank parchment once. (Re-running this on re-render wiped the drawing.)
  useEffect(() => {
    paper(canvas.current!.getContext("2d")!);
  }, []);
  // Escape closes; refs keep this listener stable across re-renders.
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  }, [onClose, busy]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busyRef.current && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pos = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * RES, y: ((e.clientY - r.top) / r.height) * RES };
  };
  const line = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const c = ctx();
    c.strokeStyle = eraser ? PAPER : color;
    c.fillStyle = c.strokeStyle;
    c.lineWidth = size * 2 * SCALE * (eraser ? 1.6 : 1);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  };
  const down = (e: RPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    canvas.current!.setPointerCapture(e.pointerId);
    history.current = [...history.current.slice(-19), ctx().getImageData(0, 0, RES, RES)];
    setUndos(history.current.length);
    const p = pos(e);
    last.current = p;
    line(p, { x: p.x + 0.01, y: p.y });
    setStrokes(s => s + 1);
  };
  const move = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = pos(e);
    line(last.current, p);
    last.current = p;
  };
  const up = () => (last.current = null);

  const undo = () => {
    const prev = history.current.pop();
    if (prev) ctx().putImageData(prev, 0, 0);
    setUndos(history.current.length);
    setStrokes(s => Math.max(0, s - 1));
  };
  const clear = () => {
    history.current = [...history.current.slice(-19), ctx().getImageData(0, 0, RES, RES)];
    setUndos(history.current.length);
    paper(ctx());
    setStrokes(0);
  };

  /** Step 1 → 2: check the drawing fits, then set the stakes. */
  const next = () => {
    if (strokes === 0) return;
    const out = document.createElement("canvas");
    out.width = out.height = PICTURE_SIZE;
    out.getContext("2d")!.drawImage(canvas.current!, 0, 0, PICTURE_SIZE, PICTURE_SIZE);
    const image = out.toDataURL("image/png");
    if (image.length > MAX_DRAWING_CHARS) {
      setError("That drawing is too detailed to seal. Simplify it a little.");
      return;
    }
    setPicture(image);
    setError(null);
    setStep("stake");
  };

  const seal = async () => {
    if (!picture || busy || !affordable) return;
    setBusy(true);
    setError(null);
    const res = await forgeRelic(title, picture, bounty, guards);
    setBusy(false);
    if (res.ok) onForged();
    else setError(res.message);
  };

  // Portalled to <body> so the lobby's grid layout can't capture it.
  return createPortal(
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="forge-title">
      <div className="modal forge-modal">
        <h2 id="forge-title">{step === "draw" ? "Hide your Relic" : "Set the stakes"}</h2>
        <p className="muted">
          {step === "draw"
            ? "Draw something precious. It will be shattered into shards and hidden in a castle for other hunters to find."
            : "Hunters must wager your bounty to enter. If they fall, their wager is yours. The first to restore it wins the bounty and their wager back."}
        </p>

        {/* The canvas stays mounted (just hidden) on the stakes step, so going back keeps the drawing. */}
        <div className="forge-body" hidden={step !== "draw"}>
          <canvas
            ref={canvas}
            className="forge-canvas"
            width={RES}
            height={RES}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={up}
          />
          <div className="forge-tools">
            <div className="forge-palette" role="radiogroup" aria-label="Ink colour">
              {COLORS.map(c => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={!eraser && color === c}
                  aria-label={`Ink ${c}`}
                  className={`swatch ${!eraser && color === c ? "on" : ""}`}
                  style={{ background: c }}
                  onClick={() => (setColor(c), setEraser(false))}
                />
              ))}
            </div>
            <div className="forge-row" role="radiogroup" aria-label="Brush size">
              {SIZES.map(s => (
                <button key={s} role="radio" aria-checked={size === s} className={`brush ${size === s ? "on" : ""}`} onClick={() => setSize(s)}>
                  <i style={{ width: s * 1.4 + 3, height: s * 1.4 + 3 }} />
                </button>
              ))}
              <button className={`brush ${eraser ? "on" : ""}`} onClick={() => setEraser(e => !e)} title="Eraser" aria-pressed={eraser}>
                ⌫
              </button>
            </div>
            <div className="forge-row">
              <button className="ghost-btn" onClick={undo} disabled={undos === 0}>
                ↶ Undo
              </button>
              <button className="ghost-btn" onClick={clear}>
                Clear
              </button>
            </div>
            <label className="forge-label">
              Name it
              <input
                className="seed-input"
                value={title}
                maxLength={MAX_TITLE_CHARS}
                placeholder="Nameless Relic"
                onChange={e => setTitle(e.target.value)}
              />
            </label>
          </div>
        </div>

        {step === "stake" && (
          <div className="stake-body">
            <div className="stake-controls">
              <div className="stake-preview">
                <img src={picture} alt="Your drawing" />
                <span>{title.trim() || "Nameless Relic"}</span>
              </div>
              <label className="stake-field">
                <span className="stake-label">
                  Bounty <b>{bounty} XP</b>
                </span>
                <input
                  type="range"
                  min={BOUNTY_MIN}
                  max={BOUNTY_MAX}
                  step={10}
                  value={bounty}
                  onChange={e => setBounty(Number(e.target.value))}
                />
                <span className="stake-hint">The wager each hunter puts down — and the prize for the first to win.</span>
              </label>
              <div className="stake-field">
                <span className="stake-label">
                  Guards <b>{guards}</b> <small>({GUARD_PRICE} XP each)</small>
                </span>
                <div className="stake-stepper">
                  <button className="ghost-btn" onClick={() => setGuards(g => Math.max(0, g - 1))} disabled={guards === 0} aria-label="Fewer guards">
                    −
                  </button>
                  <div className="stake-guards" aria-hidden="true">
                    {Array.from({ length: GUARDS_MAX }, (_, i) => (
                      <i key={i} className={i < guards ? "on" : ""} />
                    ))}
                  </div>
                  <button
                    className="ghost-btn"
                    onClick={() => setGuards(g => Math.min(GUARDS_MAX, g + 1))}
                    disabled={guards === GUARDS_MAX}
                    aria-label="More guards"
                  >
                    +
                  </button>
                </div>
                <span className="stake-hint">Monsters spread among your shards. They wake when a hunter draws near — stronger with every shard taken.</span>
              </div>
              <div className={`stake-total ${affordable ? "" : "short"}`}>
                Cost <b>{cost} XP</b> · you have <b>{balance} XP</b>
                {!affordable && <span> — lower the bounty or hire fewer guards</span>}
              </div>
            </div>
            <div className="stake-shop">
              <h3>Wand shop</h3>
              <WandShop earnedXp={earnedXp} />
            </div>
          </div>
        )}

        {error && <p className="forge-error">{error}</p>}
        <div className="modal-actions">
          {step === "draw" ? (
            <button className="primary-btn" onClick={next} disabled={strokes === 0}>
              Next: set the stakes ▶
            </button>
          ) : (
            <>
              <button className="primary-btn" onClick={seal} disabled={busy || !affordable}>
                {busy ? "Sealing…" : `☠ Seal it · ${cost} XP`}
              </button>
              <button className="ghost-btn" onClick={() => setStep("draw")} disabled={busy}>
                ◀ Back to drawing
              </button>
            </>
          )}
          <button className="ghost-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
