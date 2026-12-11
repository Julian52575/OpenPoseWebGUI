import { create } from "zustand";
import { clonePerson, nextPersonName } from "../model/person";
import type { Camera3d, Person, Project, Scene, SetName } from "../model/types";
import { DEFAULT_CAMERA, DEFAULT_CANVAS, DEFAULT_NAME } from "../model/types";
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
}

export const emptyScene = (): Scene => ({ name: DEFAULT_NAME, canvas: { ...DEFAULT_CANVAS }, people: [], reference: null });

let noticeId = 0;

export const createEditorStore = () =>
  create<EditorState>()((set, get) => ({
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
  }));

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

export function currentProject(state: Pick<EditorState, "scene" | "camera3d">): Project {
  return { ...state.scene, camera3d: state.camera3d };
}

export function findPerson(state: Pick<EditorState, "scene">, id: string | undefined): Person | undefined {
  return id === undefined ? undefined : state.scene.people.find((p) => p.id === id);
}
