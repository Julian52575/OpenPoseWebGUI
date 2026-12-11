import { lazy, Suspense, useEffect, useState } from "react";
import { currentProject, useEditor } from "./editor/store";
import { createAutosaver, loadProject } from "./persistence/autosave";
import { hasWebGL } from "./preview3d/webgl";
import CanvasEditor from "./ui/CanvasEditor";
import CreditsDialog from "./ui/CreditsDialog";
import { openFiles } from "./ui/files";
import ImportDialog from "./ui/ImportDialog";
import Inspector from "./ui/Inspector";
import Notices from "./ui/Notices";
import PeoplePanel from "./ui/PeoplePanel";
import ReferencePanel from "./ui/ReferencePanel";
import TemplateLibrary from "./ui/TemplateLibrary";
import Toolbar from "./ui/Toolbar";

const Preview3D = lazy(() => import("./preview3d/Preview3D"));

const STORAGE_WARNING =
  "Your work cannot be saved in this browser (private mode or storage full). Keep it by saving a project file.";

function useAutosave() {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadProject()
      .then((p) => {
        if (!cancelled && p) useEditor.getState().loadProject(p, true);
      })
      .catch(() => useEditor.getState().notify("warning", STORAGE_WARNING))
      .finally(() => !cancelled && setRestored(true));
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!restored) return;
    const saver = createAutosaver(() => useEditor.getState().notify("warning", STORAGE_WARNING));
    const unsubscribe = useEditor.subscribe((s, prev) => {
      if (s.scene !== prev.scene || s.camera3d !== prev.camera3d) saver.schedule(currentProject(s));
    });
    const flush = () => void saver.flush();
    window.addEventListener("pagehide", flush);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", flush);
      void saver.flush();
    };
  }, [restored]);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Text fields keep their own undo.
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      const s = useEditor.getState();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        s.undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        s.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export default function App() {
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [show3d, setShow3d] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [webgl] = useState(hasWebGL);
  useAutosave();
  useShortcuts();

  return (
    <div
      className="app"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        if (e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        setDragging(false);
        void openFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <Toolbar onOpenTemplates={() => setTemplatesOpen(true)} onOpenCredits={() => setCreditsOpen(true)} />
      <main className="workspace">
        <aside className="sidebar" aria-label="Scene">
          <PeoplePanel onAdd={() => setTemplatesOpen(true)} />
          <ReferencePanel />
        </aside>
        <CanvasEditor />
        <aside className="sidebar" aria-label="Properties">
          <Inspector />
          <section className="panel preview-panel" aria-labelledby="preview-heading">
            <div className="panel-title">
              <h2 id="preview-heading">3D preview</h2>
              <button type="button" aria-expanded={show3d} aria-controls="preview-body" onClick={() => setShow3d(!show3d)}>
                {show3d ? "Collapse" : "Expand"}
              </button>
            </div>
            <div id="preview-body" hidden={!show3d}>
              {show3d &&
                (webgl ? (
                  <div className="preview3d">
                    <Suspense fallback={<p>Loading the 3D view…</p>}>
                      <Preview3D />
                    </Suspense>
                  </div>
                ) : (
                  <p className="hint">The 3D preview needs WebGL, which this browser does not offer.</p>
                ))}
              <p className="hint">Drag to orbit, scroll to zoom, right-drag to pan. Click a point to select it.</p>
            </div>
          </section>
        </aside>
      </main>
      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          Drop a pose JSON, project file or image
        </div>
      )}
      <Notices />
      <ImportDialog />
      {templatesOpen && <TemplateLibrary onClose={() => setTemplatesOpen(false)} />}
      {creditsOpen && <CreditsDialog onClose={() => setCreditsOpen(false)} />}
    </div>
  );
}
