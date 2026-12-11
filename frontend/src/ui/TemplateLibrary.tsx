import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "../editor/store";
import { drawPose } from "../render/drawPose";
import { COLLECTIONS, type CollectionId } from "../templates/credits";
import { filterTemplates, instantiateTemplate, loadTemplates, orderCategories, type PoseTemplate } from "../templates/templates";
import { readPoseFiles, useUserFolders, type UserFolder } from "../templates/userFolders";
import Modal from "./Modal";

const THUMB = 96;
const BUILT_IN = "built-in";
const ALL = "all";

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

function authorOf(t: PoseTemplate, folders: readonly UserFolder[]): string {
  if (t.collection.startsWith("user:")) {
    const id = t.collection.slice(5);
    return `your folder ${folders.find((f) => f.id === id)?.name ?? ""}`.trim();
  }
  return `by ${COLLECTIONS[t.collection as CollectionId].author}`;
}

export default function TemplateLibrary({ onClose }: { onClose: () => void }) {
  const [builtIn, setBuiltIn] = useState<PoseTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [source, setSource] = useState(BUILT_IN);
  const [busy, setBusy] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const addPeople = useEditor((s) => s.addPeople);
  const notify = useEditor((s) => s.notify);
  const { folders, load, add, remove } = useUserFolders();

  useEffect(() => {
    loadTemplates().then(setBuiltIn, (e: Error) => setError(e.message));
    void load();
  }, [load]);

  const pool = useMemo(() => {
    if (source === BUILT_IN) return builtIn ?? [];
    const user = folders.filter((f) => source === ALL || f.id === source).flatMap((f) => f.templates);
    return source === ALL ? [...(builtIn ?? []), ...user] : user;
  }, [source, builtIn, folders]);
  const categories = useMemo(() => orderCategories(pool.map((t) => t.category)), [pool]);
  const shown = filterTemplates(pool, query, category && categories.includes(category) ? category : null);
  const folder = folders.find((f) => f.id === source);

  const addTemplate = (t: PoseTemplate) => {
    addPeople(instantiateTemplate(t, useEditor.getState().scene.canvas));
    onClose();
  };

  const onFolderPicked = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      const { folder: added, skipped, saved } = await add(await readPoseFiles(files));
      const count = added.templates.length;
      if (count === 0) {
        notify("error", `No OpenPose JSON found in “${added.name}”.`);
        return;
      }
      setSource(added.id);
      setCategory(null);
      notify("info", `Added “${added.name}”: ${count} ${count === 1 ? "pose" : "poses"}.`);
      if (skipped.length > 0) {
        notify("warning", `${skipped.length} ${skipped.length === 1 ? "file was" : "files were"} not a pose and skipped: ${skipped.slice(0, 5).join(", ")}${skipped.length > 5 ? "…" : ""}`);
      }
      if (!saved) notify("warning", `“${added.name}” could not be saved in this browser; add it again on your next visit.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Pose templates" onClose={onClose} wide>
      <div className="template-filters">
        <label className="field">
          <span>Search</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. sitting" />
        </label>
        <label className="field">
          <span>Source</span>
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value={BUILT_IN}>Built-in poses</option>
            {folders.length > 0 && <option value={ALL}>All sources</option>}
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                Folder: {f.name}
              </option>
            ))}
          </select>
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
        <div className="folder-actions">
          <button type="button" onClick={() => folderInput.current?.click()} disabled={busy}>
            {busy ? "Reading folder…" : "Add folder…"}
          </button>
          {folder && (
            <button
              type="button"
              className="danger"
              onClick={() => {
                void remove(folder.id);
                setSource(BUILT_IN);
              }}
            >
              Remove folder
            </button>
          )}
        </div>
        <input
          ref={folderInput}
          type="file"
          multiple
          hidden
          aria-label="Folder of pose JSON files"
          // Non-standard but supported by Chrome, Firefox and Safari: pick a whole folder.
          {...({ webkitdirectory: "" } as object)}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void onFolderPicked(files);
          }}
        />
      </div>
      <p className="hint">
        Add a folder from your computer to browse its poses here. Its JSON files are read in your browser and kept there;
        nothing is uploaded.
      </p>
      {error && <p role="alert">The templates could not be loaded: {error}</p>}
      {!builtIn && !error && <p>Loading templates…</p>}
      {builtIn && (
        <>
          <p className="hint" aria-live="polite">
            {shown.length} {shown.length === 1 ? "pose" : "poses"}
          </p>
          <ul className="template-grid">
            {shown.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => addTemplate(t)}>
                  <Thumbnail template={t} />
                  <span className="template-name">{t.name}</span>
                  <span className="visually-hidden">, </span>
                  <span className="template-meta">
                    {t.category} · {authorOf(t, folders)}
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
