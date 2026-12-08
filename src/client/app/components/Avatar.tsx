import { heroFor } from "../../data/heroes";
import { HeroSprite } from "./HeroSprite";

/** Portrait of the player's chosen hero. */
export function Avatar({ variant, size = 88 }: { variant: number; size?: number }) {
  const hero = heroFor(variant);
  // Hero art fills roughly the bottom 22px of each 28px frame.
  const scale = Math.max(1, Math.floor(size / 22));
  return (
    <div
      className="avatar-portrait"
      style={{ width: size, height: size, background: `radial-gradient(circle at 50% 40%, ${hero.aura}44, #120c1c 70%)` }}
    >
      <HeroSprite hero={hero} scale={scale} animate={false} />
    </div>
  );
}
