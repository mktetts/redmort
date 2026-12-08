import { useEffect, useState } from "react";

export type DeviceClass = "desktop" | "tablet" | "mobile";

export interface Viewport {
  w: number;
  h: number;
  device: DeviceClass;
  landscape: boolean;
  /** Coarse pointer (finger) — show on-screen controls. */
  touch: boolean;
}

function measure(): Viewport {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const device: DeviceClass = w >= 1200 && h >= 620 ? "desktop" : w >= 760 && h >= 540 ? "tablet" : "mobile";
  const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  return { w, h, device, landscape: w > h, touch };
}

/** Live viewport size + device class, used to pick a no-scroll layout for each screen. */
export function useViewport(): Viewport {
  const [vp, setVp] = useState(measure);
  useEffect(() => {
    const onResize = () => setVp(measure());
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  return vp;
}
