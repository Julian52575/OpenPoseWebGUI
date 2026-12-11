import { useRef } from "react";

interface Props {
  label: string;
  /** Width of the panel it resizes, in CSS pixels. */
  value: number;
  max: number;
  onChange: (width: number) => void;
  /** Which side of the canvas the panel is on: dragging towards the canvas widens it. */
  side: "left" | "right";
  controls: string;
}

const STEP = 16;

/**
 * The draggable border of a side panel (WAI-ARIA window splitter): drag it,
 * or focus it and use the arrow keys, Home / End, or Enter to collapse and
 * restore. Width goes from 0 (only the border left) to `max`.
 */
export default function Splitter({ label, value, max, onChange, side, controls }: Props) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const restore = useRef(max);
  const clamp = (w: number) => Math.round(Math.min(max, Math.max(0, w)));
  const grow = side === "left" ? 1 : -1;

  const toggle = () => {
    if (value > 0) {
      restore.current = value;
      onChange(0);
    } else {
      onChange(restore.current || max);
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={controls}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      tabIndex={0}
      className="splitter"
      title={`${label}: drag, or double-click to collapse`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = { x: e.clientX, width: value };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) onChange(clamp(d.width + (e.clientX - d.x) * grow));
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={toggle}
      onKeyDown={(e) => {
        const step = e.shiftKey ? STEP * 4 : STEP;
        const keys: Record<string, () => number> = {
          ArrowRight: () => value + step * grow,
          ArrowLeft: () => value - step * grow,
          Home: () => 0,
          End: () => max,
        };
        if (keys[e.key]) {
          e.preventDefault();
          onChange(clamp(keys[e.key]()));
        } else if (e.key === "Enter") {
          e.preventDefault();
          toggle();
        }
      }}
    >
      <span className="splitter-grip" aria-hidden="true" />
    </div>
  );
}
