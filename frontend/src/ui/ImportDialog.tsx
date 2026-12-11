import { applyImport, type ImportMode } from "./actions";
import { clearPendingImport, usePendingImport } from "./importRequest";
import Modal from "./Modal";

/** Asks whether an import replaces the scene or adds to it. */
export default function ImportDialog() {
  const pending = usePendingImport((s) => s.pending);
  if (!pending) return null;
  const count = pending.kind === "project" ? pending.project.people.length : pending.people.length;
  const choose = (mode: ImportMode) => {
    clearPendingImport();
    applyImport(pending, mode);
  };
  return (
    <Modal title="Import" onClose={clearPendingImport}>
      <p>
        The file holds {count} {count === 1 ? "person" : "people"}. Open it in a new tab, replace the current scene,
        or add {count === 1 ? "this person" : "them"} to it?
      </p>
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={() => choose("tab")}>
          Open in new tab
        </button>
        <button type="button" onClick={() => choose("replace")}>
          Replace scene
        </button>
        <button type="button" onClick={() => choose("add")}>
          Add to scene
        </button>
        <button type="button" onClick={clearPendingImport}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
