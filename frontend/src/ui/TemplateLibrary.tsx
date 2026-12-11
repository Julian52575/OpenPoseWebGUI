import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "../editor/store";
import { drawPose } from "../render/drawPose";
import { COLLECTIONS } from "../templates/credits";
import { CATEGORY_ORDER, filterTemplates, instantiateTemplate, loadTemplates, type PoseTemplate } from "../templates/templates";
import Modal from "./Modal";

const THUMB = 96;

function Thumbnail({ template }: { template: PoseTemplate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    // Laid out on a 512 px canvas and drawn scaled down, so sticks keep their proportions.
    const people = instantiateTemplate(template, { width: 512, height: 512 });
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, THUMB, THUMB);
    drawPose(ctx, people, { scale: THUMB / 512 });
  }, [template]);
  return <canvas ref={ref} width={THUMB} height={THUMB} aria-hidden="true" />;
}

export default function TemplateLibrary({ onClose }: { onClose: () => void }) {
  const [all, setAll] = useState<PoseTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const addPeople = useEditor((s) => s.addPeople);

  useEffect(() => {
    loadTemplates().then(setAll, (e: Error) => setError(e.message));
  }, []);

  const categories = useMemo(() => {
    const present = new Set(all?.map((t) => t.category));
    return CATEGORY_ORDER.filter((c) => present.has(c));
  }, [all]);
  const shown = all ? filterTemplates(all, query, category) : [];

  const add = (t: PoseTemplate) => {
    const canvas = useEditor.getState().scene.canvas;
    addPeople(instantiateTemplate(t, canvas));
    onClose();
  };

  return (
    <Modal title="Pose templates" onClose={onClose} wide>
      <div className="template-filters">
        <label className="field">
          <span>Search</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. sitting" />
        </label>
        <label className="field">
          <span>Category</span>
          <select value={category ?? ""} onChange={(e) => setCategory(e.target.value || null)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p role="alert">The templates could not be loaded: {error}</p>}
      {!all && !error && <p>Loading templates…</p>}
      {all && (
        <>
          <p className="hint" aria-live="polite">
            {shown.length} {shown.length === 1 ? "pose" : "poses"}
          </p>
          <ul className="template-grid">
            {shown.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => add(t)}>
                  <Thumbnail template={t} />
                  <span className="template-name">{t.name}</span>
                  <span className="visually-hidden">, </span>
                  <span className="template-meta">
                    {t.category} · by {COLLECTIONS[t.collection].author}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
