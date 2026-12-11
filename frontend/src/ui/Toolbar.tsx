import { useRef } from "react";
import { useEditor } from "../editor/store";
import { copyJson, copyPng, exportJson, exportPng, exportProject, newScene } from "./actions";
import CanvasSizeControl from "./CanvasSizeControl";
import { openFiles } from "./files";

interface Props {
  onOpenTemplates: () => void;
  onOpenCredits: () => void;
}

export default function Toolbar({ onOpenTemplates, onOpenCredits }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const showLabels = useEditor((s) => s.showLabels);
  const setShowLabels = useEditor((s) => s.setShowLabels);
  const poseName = useEditor((s) => s.scene.name);
  const dispatch = useEditor((s) => s.dispatch);

  return (
    <header className="toolbar">
      <h1>OpenPose Editor</h1>
      <div role="toolbar" aria-label="File" className="group">
        <button type="button" onClick={newScene} title="Opens a new tab; the others stay open">
          New scene
        </button>
        <button type="button" onClick={() => fileRef.current?.click()}>
          Open…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json,image/*"
          hidden
          aria-label="Open a pose JSON, project file or reference image"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void openFiles(files);
          }}
        />
        <button type="button" onClick={onOpenTemplates}>
          Add pose…
        </button>
      </div>
      <div role="toolbar" aria-label="Export" className="group">
        <label className="pose-name">
          <span>Pose name</span>
          <input
            value={poseName}
            placeholder="pose"
            onChange={(e) => dispatch({ type: "setName", name: e.target.value }, { coalesce: "pose-name" })}
            title="Names the exported files"
          />
        </label>
        <button type="button" onClick={() => void exportJson()}>
          JSON
        </button>
        <button type="button" onClick={() => void exportPng()}>
          PNG
        </button>
        <button type="button" onClick={() => void copyJson()}>
          Copy JSON
        </button>
        <button type="button" onClick={() => void copyPng()}>
          Copy PNG
        </button>
        <button type="button" onClick={() => void exportProject()}>
          Save project
        </button>
      </div>
      <div role="toolbar" aria-label="Edit" className="group">
        <button type="button" onClick={undo} disabled={!canUndo} aria-keyshortcuts="Control+Z">
          Undo
        </button>
        <button type="button" onClick={redo} disabled={!canRedo} aria-keyshortcuts="Control+Shift+Z">
          Redo
        </button>
        <label className="check">
          <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
          Labels
        </label>
      </div>
      <CanvasSizeControl />
      <button type="button" onClick={onOpenCredits}>
        About
      </button>
    </header>
  );
}
