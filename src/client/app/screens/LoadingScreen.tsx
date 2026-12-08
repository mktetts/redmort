import { useEffect } from "react";
import { heroFor } from "../../data/heroes";
import { HeroSprite } from "../components/HeroSprite";
import { Logo } from "../components/Logo";

const LOADING_MS = 1800;

const LINES = ["Raising the castle walls…", "Shattering the Relic…", "Hiding the shards…", "Lighting the torches…"];

/** Brief transition between the lobby and the dungeon. */
export function LoadingScreen({ avatar, label, onDone }: { avatar: number; label: string | null; onDone: () => void }) {
  const hero = heroFor(avatar);
  useEffect(() => {
    const id = setTimeout(onDone, LOADING_MS);
    return () => clearTimeout(id);
  }, [onDone]);

  return (
    <div className="loading-screen">
      <div className="loading-center">
        <Logo size={72} />
        <h1>RedMort</h1>
        <div className="loading-hero">
          <HeroSprite hero={hero} scale={5} state="run" />
        </div>
        <div className="loading-bar" style={{ animationDuration: `${LOADING_MS}ms` }}>
          <div className="loading-fill" style={{ animationDuration: `${LOADING_MS}ms` }} />
        </div>
        <div className="loading-lines">
          {LINES.map((l, i) => (
            <span key={l} style={{ animationDelay: `${(i * LOADING_MS) / LINES.length}ms` }}>
              {l}
            </span>
          ))}
        </div>
        {label && <div className="loading-seed">{label}</div>}
      </div>
    </div>
  );
}
