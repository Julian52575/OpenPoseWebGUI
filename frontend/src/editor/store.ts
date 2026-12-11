import { create } from "zustand";
import { estimateDepth } from "../model/depth";
import { clonePerson, nextPersonName } from "../model/person";
import type { Camera3d, Person, Project, Scene, SetName } from "../model/types";
import { DEFAULT_CAMERA, DEFAULT_CANVAS, DEFAULT_NAME } from "../model/types";
import { keepOnHotUpdate } from "./hmr";
import { applyCommand, type Command, type NodeRef } from "./commands";

export type { NodeRef };

export interface PointRef {
  set: SetName;
  index: number;
}
export interface Selection {
  personId: string;
  point: PointRef | null;
}

export type NoticeKind = "info" | "warning" | "error";
export interface Notice {
  id: number;
  kind: NoticeKind;
  text: string;
}

export interface DispatchOptions {
  /** Consecutive commands with the same key (one drag, one slider move) make a single undo step. */
  coalesce?: string;
}

const HISTORY_LIMIT = 200;

/** One tab's editing state; the active tab's lives in the top-level fields. */
export interface Doc {
  scene: Scene;
  past: Scene[];
  future: Scene[];
  lastCoalesce: string | null;
  selection: Selection | null;
  selectedNodes: NodeRef[];
  camera3d: Camera3d;
}

export interface TabInfo {
  id: string;
  name: string;
  /** Whether closing it loses something: people or a reference image. */
  hasContent: boolean;
}

export interface EditorState {
  scene: Scene;
  past: Scene[];
  future: Scene[];
  lastCoalesce: string | null;
  selection: Selection | null;
  /** Every selected point, the primary one included; Shift+click adds or removes. */
  selectedNodes: NodeRef[];
  camera3d: Camera3d;
  showLabels: boolean;
  notices: Notice[];
  /** Tab ids in display order. */
  tabs: string[];
  activeTab: string;
  /** The inactive tabs. */
  stash: Record<string, Doc>;

  dispatch: (cmd: Command, options?: DispatchOptions) => void;
  undo: () => void;
  redo: () => void;
  select: (selection: Selection | null) => void;
  /** Adds the point to the selection, or removes it if already there. */
  toggleNode: (node: NodeRef) => void;
  setCamera: (camera: Camera3d) => void;
  setShowLabels: (show: boolean) => void;
  notify: (kind: NoticeKind, text: string) => void;
  dismissNotice: (id: number) => void;
  /** Loads a whole project; clears history when `fresh` (restoring autosave, new scene). */
  loadProject: (project: Project, fresh?: boolean) => void;
  addPeople: (people: Person[]) => void;
  duplicatePerson: (personId: string) => void;
  deletePerson: (personId: string) => void;
  /** Guesses every person's depth from bone lengths, and says who could not be read. */
  guessDepth: () => void;
  /** Re-renders the pose as the 3D camera sees it, then makes that camera the front one. */
  applyCameraView: () => void;
  /** Opens a tab, empty or holding `project`, and switches to it. */
  newTab: (project?: Project) => void;
  switchTab: (id: string) => void;
  /** Closing the last tab leaves a new empty one. */
  closeTab: (id: string) => void;
  /** Replaces every tab (restoring the autosave). */
  loadWorkspace: (projects: readonly Project[], active: number) => void;
}

export const emptyScene = (): Scene => ({ name: DEFAULT_NAME, canvas: { ...DEFAULT_CANVAS }, people: [], reference: null });

let noticeId = 0;
let tabId = 0;
// Random part: a hot update restarts the counter while old tabs stay open.
const nextTabId = () => `tab-${++tabId}-${Math.random().toString(36).slice(2, 8)}`;

const freshDoc = (project?: Project): Doc => {
  const { camera3d, ...scene } = project ?? { ...emptyScene(), camera3d: { ...DEFAULT_CAMERA } };
  return { scene, past: [], future: [], lastCoalesce: null, selection: null, selectedNodes: [], camera3d };
};

/** A copy of the camera: the 3D view only moves to camera states it did not report itself. */
const restored = (doc: Doc): Doc => ({ ...doc, camera3d: { ...doc.camera3d } });

const docOf = (s: EditorState): Doc => ({
  scene: s.scene,
  past: s.past,
  future: s.future,
  lastCoalesce: s.lastCoalesce,
  selection: s.selection,
  selectedNodes: s.selectedNodes,
  camera3d: s.camera3d,
});

const FIRST_TAB = "tab-0";

export const createEditorStore = () =>
  create<EditorState>()((set, get) => ({
    tabs: [FIRST_TAB],
    activeTab: FIRST_TAB,
    stash: {},
    scene: emptyScene(),
    past: [],
    future: [],
    lastCoalesce: null,
    selection: null,
    selectedNodes: [],
    camera3d: { ...DEFAULT_CAMERA },
    showLabels: false,
    notices: [],

    dispatch: (cmd, options = {}) => {
      const { scene, past, lastCoalesce } = get();
      const next = applyCommand(scene, cmd);
      if (next === scene) return;
      const merge = options.coalesce !== undefined && options.coalesce === lastCoalesce;
      set({
        scene: next,
        past: merge ? past : [...past, scene].slice(-HISTORY_LIMIT),
        future: [],
        lastCoalesce: options.coalesce ?? null,
        ...validState(get(), next),
      });
    },
    undo: () => {
      const { past, scene, future } = get();
      const prev = past.at(-1);
      if (!prev) return;
      set({
        scene: prev,
        past: past.slice(0, -1),
        future: [scene, ...future],
        lastCoalesce: null,
        ...validState(get(), prev),
      });
    },
    redo: () => {
      const { past, scene, future } = get();
      const next = future[0];
      if (!next) return;
      set({
        scene: next,
        past: [...past, scene],
        future: future.slice(1),
        lastCoalesce: null,
        ...validState(get(), next),
      });
    },
    select: (selection) => set({ ...selected(selection), lastCoalesce: null }),
    toggleNode: (node) => {
      const nodes = get().selectedNodes;
      const has = nodes.some((n) => sameNode(n, node));
      const rest = has ? nodes.filter((n) => !sameNode(n, node)) : [...nodes, node];
      const primary = rest.at(-1);
      set({
        selectedNodes: rest,
        selection: primary
          ? { personId: primary.personId, point: { set: primary.set, index: primary.index } }
          : { personId: node.personId, point: null },
        lastCoalesce: null,
      });
    },
    setCamera: (camera3d) => set({ camera3d }),
    setShowLabels: (showLabels) => set({ showLabels }),
    notify: (kind, text) => set({ notices: [...get().notices, { id: ++noticeId, kind, text }] }),
    dismissNotice: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
    loadProject: (project, fresh = false) => {
      const { camera3d, ...scene } = project;
      if (fresh) {
        set({ scene, past: [], future: [], lastCoalesce: null, ...selected(null), camera3d });
      } else {
        get().dispatch({ type: "replaceScene", scene });
        set({ camera3d, ...selected(null) });
      }
    },
    addPeople: (people) => {
      if (people.length === 0) return;
      // Imported names may clash with people already in the scene.
      const named: Person[] = [];
      for (const p of people) named.push({ ...p, name: nextPersonName([...get().scene.people, ...named]) });
      get().dispatch({ type: "addPeople", people: named });
      set(selected({ personId: named[0].id, point: null }));
    },
    duplicatePerson: (personId) => {
      const { scene } = get();
      const person = scene.people.find((p) => p.id === personId);
      if (!person) return;
      const copy = clonePerson(person, `${person.name} copy`);
      const moved = applyCommand(
        { ...scene, people: [copy] },
        { type: "translatePerson", personId: copy.id, dx: 20, dy: 20 },
      ).people[0];
      get().dispatch({ type: "addPeople", people: [moved] });
      set(selected({ personId: moved.id, point: null }));
    },
    deletePerson: (personId) => get().dispatch({ type: "deletePerson", personId }),
    guessDepth: () => {
      const { people } = get().scene;
      if (people.length === 0) return;
      const failed = people.filter((p) => estimateDepth(p) === null).map((p) => p.name);
      get().dispatch({ type: "estimateDepth" });
      const done = people.length - failed.length;
      if (done > 0) get().notify("info", `Depth guessed for ${done} ${done === 1 ? "person" : "people"}. Check it in the 3D view: arms and knees are assumed to point towards the camera.`);
      if (failed.length > 0) get().notify("warning", `No depth for ${failed.join(", ")}: the neck and at least one whole limb or the shoulders must be visible.`);
    },
    applyCameraView: () => {
      const { yaw, pitch, distance } = get().camera3d;
      get().dispatch({ type: "viewFrom", view: { yaw, pitch } });
      set({ camera3d: { yaw: 0, pitch: 0, distance } });
    },
    newTab: (project) => {
      const s = get();
      const id = nextTabId();
      const at = s.tabs.indexOf(s.activeTab) + 1;
      set({
        ...freshDoc(project),
        tabs: [...s.tabs.slice(0, at), id, ...s.tabs.slice(at)],
        activeTab: id,
        stash: { ...s.stash, [s.activeTab]: docOf(s) },
      });
    },
    switchTab: (id) => {
      const s = get();
      const doc = s.stash[id];
      if (id === s.activeTab || !doc) return;
      const { [id]: _, ...rest } = s.stash;
      set({ ...restored(doc), activeTab: id, stash: { ...rest, [s.activeTab]: docOf(s) } });
    },
    closeTab: (id) => {
      const s = get();
      if (!s.tabs.includes(id)) return;
      const tabs = s.tabs.filter((t) => t !== id);
      const { [id]: _, ...stash } = s.stash;
      if (tabs.length === 0) {
        const fresh = nextTabId();
        set({ ...freshDoc(), tabs: [fresh], activeTab: fresh, stash: {} });
      } else if (id !== s.activeTab) {
        set({ tabs, stash });
      } else {
        // Like a browser: the tab to the right, or else the one to the left.
        const next = tabs[Math.min(s.tabs.indexOf(id), tabs.length - 1)];
        const { [next]: doc, ...others } = stash;
        set({ ...restored(doc), tabs, activeTab: next, stash: others });
      }
    },
    loadWorkspace: (projects, active) => {
      if (projects.length === 0) return;
      const ids = projects.map(() => nextTabId());
      const current = Math.min(Math.max(0, active), projects.length - 1);
      const stash = Object.fromEntries(ids.flatMap((id, i) => (i === current ? [] : [[id, freshDoc(projects[i])]])));
      set({ ...freshDoc(projects[current]), tabs: ids, activeTab: ids[current], stash });
    },
  }));

/** Name and content of every tab, the active one included. */
export function tabInfo(s: Pick<EditorState, "tabs" | "activeTab" | "stash" | "scene">): TabInfo[] {
  return s.tabs.map((id) => {
    const scene = id === s.activeTab ? s.scene : s.stash[id].scene;
    return { id, name: scene.name, hasContent: scene.people.length > 0 || scene.reference !== null };
  });
}

/** Every tab as a project, in order, and the active tab's index. */
export function workspace(s: EditorState): { projects: Project[]; active: number } {
  return {
    projects: s.tabs.map((id) => (id === s.activeTab ? currentProject(s) : currentProject(s.stash[id]))),
    active: s.tabs.indexOf(s.activeTab),
  };
}

export const sameNode = (a: NodeRef, b: NodeRef) => a.personId === b.personId && a.set === b.set && a.index === b.index;

/** State for a plain (non-additive) selection. */
function selected(selection: Selection | null): Pick<EditorState, "selection" | "selectedNodes"> {
  return {
    selection,
    selectedNodes: selection?.point ? [{ personId: selection.personId, ...selection.point }] : [],
  };
}

function validState(state: EditorState, scene: Scene): Pick<EditorState, "selection" | "selectedNodes"> {
  return {
    selection: validSelection(state.selection, scene),
    selectedNodes: state.selectedNodes.filter((n) => scene.people.find((p) => p.id === n.personId)?.[n.set][n.index]),
  };
}

function validSelection(sel: Selection | null, scene: Scene): Selection | null {
  if (!sel) return null;
  const person = scene.people.find((p) => p.id === sel.personId);
  if (!person) return null;
  if (sel.point && !person[sel.point.set][sel.point.index]) return { ...sel, point: null };
  return sel;
}

export const useEditor = createEditorStore();
keepOnHotUpdate(import.meta.hot, "editor", useEditor);
// Ids carried over by a hot update must not be handed out again.
noticeId = Math.max(0, ...useEditor.getState().notices.map((n) => n.id));

export function currentProject(state: Pick<EditorState, "scene" | "camera3d">): Project {
  return { ...state.scene, camera3d: state.camera3d };
}

export function findPerson(state: Pick<EditorState, "scene">, id: string | undefined): Person | undefined {
  return id === undefined ? undefined : state.scene.people.find((p) => p.id === id);
}
