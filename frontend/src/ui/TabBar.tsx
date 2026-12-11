import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { tabInfo, useEditor, type TabInfo } from "../editor/store";
import Modal from "./Modal";

const label = (t: TabInfo) => t.name.trim() || "Untitled";

/** One tab per open pose. Buttons rather than ARIA tabs, since each has its own close button. */
export default function TabBar() {
  const state = useEditor(
    useShallow((s) => ({ tabs: s.tabs, activeTab: s.activeTab, stash: s.stash, scene: s.scene })),
  );
  const { activeTab } = state;
  const infos = tabInfo(state);
  const { switchTab, closeTab, newTab } = useEditor.getState();
  const [confirm, setConfirm] = useState<TabInfo | null>(null);

  const close = (t: TabInfo) => (t.hasContent ? setConfirm(t) : closeTab(t.id));

  return (
    <nav className="tabbar" aria-label="Open poses">
      <ul>
        {infos.map((t) => (
          <li key={t.id} className={t.id === activeTab ? "tab active" : "tab"}>
            <button
              type="button"
              className="tab-name"
              aria-current={t.id === activeTab ? "true" : undefined}
              onClick={() => switchTab(t.id)}
              onAuxClick={(e) => e.button === 1 && close(t)}
            >
              {label(t)}
            </button>
            <button type="button" className="tab-close" aria-label={`Close ${label(t)}`} title="Close" onClick={() => close(t)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="tab-new" aria-label="New tab" title="New tab" onClick={() => newTab()}>
        +
      </button>
      {confirm && (
        <Modal title="Close tab" onClose={() => setConfirm(null)}>
          <p>Close “{label(confirm)}”? Its pose is lost unless you saved it as a project file; undo cannot bring it back.</p>
          <div className="dialog-actions">
            <button
              type="button"
              className="danger"
              onClick={() => {
                closeTab(confirm.id);
                setConfirm(null);
              }}
            >
              Close tab
            </button>
            <button type="button" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </nav>
  );
}
