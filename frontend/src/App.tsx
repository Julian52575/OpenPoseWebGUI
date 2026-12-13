import { lazy, Suspense, useEffect, useState } from "react";
import { useEditor, workspace } from "./editor/store";
import { createAutosaver, loadWorkspace } from "./persistence/autosave";
import { hasWebGL } from "./preview3d/webgl";
import CameraPanel from "./ui/CameraPanel";
import CanvasEditor from "./ui/CanvasEditor";
import CreditsDialog from "./ui/CreditsDialog";
import { openFiles } from "./ui/files";
import ImportDialog from "./ui/ImportDialog";
import Inspector from "./ui/Inspector";
import Notices from "./ui/Notices";
import PeoplePanel from "./ui/PeoplePanel";
import ReferencePanel from "./ui/ReferencePanel";
import TemplateLibrary from "./ui/TemplateLibrary";
import Splitter from "./ui/Splitter";
import TabBar from "./ui/TabBar";
import Toolbar from "./ui/Toolbar";
import { usePanelWidth } from "./ui/usePanelWidth";

/** A collapsed panel keeps its (empty) grid track; only its border stays. */
const COLLAPSED = { padding: 0, visibility: "hidden" } as const;

const Preview3D = lazy(() => import("./preview3d/Preview3D"));

const STORAGE_WARNING =
  "Your work cannot be saved in this browser (private mode or storage full). Keep it by saving a project file.";

function useAutosave() {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadWorkspace()
      .then((w) => {
        if (!cancelled && w) useEditor.getState().loadWorkspace(w.projects, w.active);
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
      if (s.scene !== prev.scene || s.camera3d !== prev.camera3d || s.tabs !== prev.tabs || s.activeTab !== prev.activeTab) {
        saver.schedule(workspace(s));
      }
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
  // Which view fills the middle; the other sits in the side panel.
  const [focus3d, setFocus3d] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [webgl] = useState(hasWebGL);
  const [left, setLeft, leftMax] = usePanelWidth("left", 15);
  const [right, setRight, rightMax] = usePanelWidth("right", 19);
  useAutosave();
  useShortcuts();
  const view3d = webgl ? (
    <div className="preview-view">
      <Suspense fallback={<p>Loading the 3D view…</p>}>
        <Preview3D />
      </Suspense>
    </div>
  ) : (
    <p className="hint">The 3D preview needs WebGL, which this browser does not offer.</p>
  );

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
      <TabBar />
      <main className="workspace" style={{ gridTemplateColumns: `${left}px auto minmax(0, 1fr) auto ${right}px` }}>
        <aside id="scene-panel" className="sidebar" aria-label="Scene" inert={left === 0} style={left === 0 ? COLLAPSED : undefined}>
          <PeoplePanel onAdd={() => setTemplatesOpen(true)} />
          <ReferencePanel />
        </aside>
        <Splitter label="Resize the scene panel" value={left} max={leftMax} onChange={setLeft} side="left" controls="scene-panel" />
        {focus3d ? (
          <section className="canvas-area main-3d" aria-label="3D view">
            {view3d}
          </section>
        ) : (
          <CanvasEditor />
        )}
        <Splitter
          label="Resize the properties panel"
          value={right}
          max={rightMax}
          onChange={setRight}
          side="right"
          controls="properties-panel"
        />
        <aside
          id="properties-panel"
          className="sidebar"
          aria-label="Properties"
          inert={right === 0}
          style={right === 0 ? COLLAPSED : undefined}
        >
          <Inspector />
          <section className="panel preview-panel" aria-labelledby="preview-heading">
            <div className="panel-title">
              <h2 id="preview-heading">{focus3d ? "2D canvas" : "3D preview"}</h2>
              <button
                type="button"
                aria-pressed={focus3d}
                disabled={!webgl}
                onClick={() => setFocus3d(!focus3d)}
                title="Swaps the 2D canvas and the 3D view between the middle and this panel"
              >
                3D in the middle
              </button>
              <button type="button" aria-expanded={show3d} aria-controls="preview-body" onClick={() => setShow3d(!show3d)}>
                {show3d ? "Collapse" : "Expand"}
              </button>
            </div>
            <div id="preview-body" hidden={!show3d}>
              {show3d &&
                (focus3d ? (
                  <div className="preview-view">
                    <CanvasEditor />
                  </div>
                ) : (
                  view3d
                ))}
              <p className="hint">
                Drag to orbit, scroll to zoom, right-drag to pan. Drag a point to move it across the screen (orbit first
                to change its depth); Shift+drag changes only its depth.
              </p>
            </div>
            <CameraPanel />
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
