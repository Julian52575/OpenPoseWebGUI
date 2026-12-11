import { useCallback, useState } from "react";

const KEY = "openpose-web:panel-width:";

function remToPx(rem: number): number {
  const size = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return rem * (Number.isFinite(size) && size > 0 ? size : 16);
}

/**
 * Width of a side panel in pixels: at most its default (`maxRem`), at least 0.
 * Remembered in localStorage, which is a UI preference, not part of the scene.
 */
export function usePanelWidth(side: "left" | "right", maxRem: number): [number, (w: number) => void, number] {
  const [max] = useState(() => remToPx(maxRem));
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(KEY + side) ?? NaN);
    return Number.isFinite(saved) ? Math.min(max, Math.max(0, saved)) : max;
  });
  const set = useCallback(
    (w: number) => {
      setWidth(w);
      try {
        localStorage.setItem(KEY + side, String(w));
      } catch {
        // Private mode: the width just isn't remembered.
      }
    },
    [side],
  );
  return [width, set, max];
}
