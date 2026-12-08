import { useEffect, useState } from "react";
import type { RelicDef } from "../../shared/relic";
import { renderPicture, slicePieces, type Piece } from "./slice";

/** The picture (data URL) and jigsaw pieces of a Relic, for lobby previews. Null while rendering. */
export function useRelicPicture(h: RelicDef | null): { picture: string; pieces: Piece[] } | null {
  const [out, setOut] = useState<{ id: string; picture: string; pieces: Piece[] } | null>(null);
  const key = h ? `${h.id}:${h.seed}` : null;
  useEffect(() => {
    if (!h || !key) return;
    let alive = true;
    void renderPicture(h)
      .then(c => alive && setOut({ id: key, picture: c.toDataURL("image/png"), pieces: slicePieces(h) }))
      .catch(err => console.error("RedMort: could not render the Relic", err));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-render only when the Relic itself changes
  }, [key]);
  return out && out.id === key ? out : null;
}
