import { useState } from "react";
import { useHunts } from "../../services/hunts";

/** A player's Snoovatar, or a lettered disc when they have none (or it fails to load). */
export function Snoo({ user, size = 28, className = "" }: { user: string | null | undefined; size?: number; className?: string }) {
  const { snoo } = useHunts();
  const [broken, setBroken] = useState(false);
  const url = user ? snoo[user] : undefined;
  const style = { width: size, height: size };
  if (url && !broken)
    return <img className={`snoo ${className}`} src={url} alt="" style={style} loading="lazy" onError={() => setBroken(true)} />;
  return (
    <span className={`snoo snoo-blank ${className}`} style={{ ...style, fontSize: Math.round(size * 0.5) }} aria-hidden="true">
      {(user ?? "?").charAt(0).toUpperCase()}
    </span>
  );
}
