import { useRef } from "react";
import { useEditor } from "../editor/store";
import type { ReferenceImage } from "../model/types";
import { fitCanvasToReference, setReferenceFromFile } from "./actions";

let gesture = 0;

export default function ReferencePanel() {
  const reference = useEditor((s) => s.scene.reference);
  const dispatch = useEditor((s) => s.dispatch);
  const fileRef = useRef<HTMLInputElement>(null);
  const update = (patch: Partial<ReferenceImage>, key?: string) =>
    dispatch({ type: "updateReference", patch }, key ? { coalesce: key } : undefined);

  return (
    <section className="panel" aria-labelledby="reference-heading">
      <h2 id="reference-heading">Reference image</h2>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="Reference image file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void setReferenceFromFile(f);
        }}
      />
      <div className="button-grid">
        <button type="button" onClick={() => fileRef.current?.click()}>
          {reference ? "Replace image…" : "Load image…"}
        </button>
        {reference && (
          <>
            <button type="button" onClick={() => void fitCanvasToReference()}>
              Fit canvas to image
            </button>
            <button type="button" className="danger" onClick={() => dispatch({ type: "setReference", reference: null })}>
              Remove image
            </button>
          </>
        )}
      </div>
      {!reference && <p className="hint">Or drop an image on the page, or paste one onto the canvas.</p>}
      {reference && (
        <>
          <label className="check">
            <input type="checkbox" checked={reference.locked} onChange={(e) => update({ locked: e.target.checked })} />
            Locked
          </label>
          <div className="xyz">
            {(["x", "y"] as const).map((axis) => (
              <label className="field" key={axis}>
                <span>{axis}</span>
                <input
                  type="number"
                  value={Math.round(reference[axis])}
                  disabled={reference.locked}
                  onChange={(e) => e.target.value !== "" && update({ [axis]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <label className="field">
            <span>Scale ({Math.round(reference.scale * 100)}%)</span>
            <input
              type="range"
              min={0.05}
              max={4}
              step={0.01}
              value={reference.scale}
              disabled={reference.locked}
              onPointerDown={() => (gesture += 1)}
              onChange={(e) => update({ scale: Number(e.target.value) }, `ref-scale-${gesture}`)}
            />
          </label>
          <label className="field">
            <span>Opacity ({Math.round(reference.opacity * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={reference.opacity}
              onPointerDown={() => (gesture += 1)}
              onChange={(e) => update({ opacity: Number(e.target.value) }, `ref-opacity-${gesture}`)}
            />
          </label>
          <p className="hint">Drag the image on the canvas to move it while it is unlocked.</p>
        </>
      )}
    </section>
  );
}
