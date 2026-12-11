import { useEffect, useState } from "react";
import { useEditor } from "../editor/store";

export const PRESETS: readonly [number, number][] = [
  [512, 512],
  [512, 768],
  [768, 512],
  [1024, 1024],
  [832, 1216],
];

const MAX = 8192;

export default function CanvasSizeControl() {
  const canvas = useEditor((s) => s.scene.canvas);
  const dispatch = useEditor((s) => s.dispatch);
  const [w, setW] = useState(String(canvas.width));
  const [h, setH] = useState(String(canvas.height));
  useEffect(() => {
    setW(String(canvas.width));
    setH(String(canvas.height));
  }, [canvas.width, canvas.height]);

  const preset = PRESETS.find(([pw, ph]) => pw === canvas.width && ph === canvas.height);
  const apply = () => {
    const width = Math.round(Number(w));
    const height = Math.round(Number(h));
    if (width >= 1 && height >= 1 && width <= MAX && height <= MAX) dispatch({ type: "setCanvas", canvas: { width, height } });
    else {
      setW(String(canvas.width));
      setH(String(canvas.height));
    }
  };

  return (
    <fieldset className="group canvas-size">
      <legend>Canvas</legend>
      <label>
        <span className="visually-hidden">Canvas size preset</span>
        <select
          value={preset ? preset.join("x") : "custom"}
          onChange={(e) => {
            if (e.target.value === "custom") return;
            const [width, height] = e.target.value.split("x").map(Number);
            dispatch({ type: "setCanvas", canvas: { width, height } });
          }}
        >
          {PRESETS.map(([pw, ph]) => (
            <option key={`${pw}x${ph}`} value={`${pw}x${ph}`}>
              {pw} × {ph}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
      </label>
      <label>
        <span className="visually-hidden">Canvas width</span>
        <input type="number" min={1} max={MAX} value={w} onChange={(e) => setW(e.target.value)} onBlur={apply} onKeyDown={(e) => e.key === "Enter" && apply()} />
      </label>
      <span aria-hidden="true">×</span>
      <label>
        <span className="visually-hidden">Canvas height</span>
        <input type="number" min={1} max={MAX} value={h} onChange={(e) => setH(e.target.value)} onBlur={apply} onKeyDown={(e) => e.key === "Enter" && apply()} />
      </label>
    </fieldset>
  );
}
