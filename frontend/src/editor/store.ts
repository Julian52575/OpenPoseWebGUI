import { create } from "zustand";
import { clonePerson, nextPersonName } from "../model/person";
import type { Camera3d, Person, Project, Scene, SetName } from "../model/types";
import { DEFAULT_CAMERA, DEFAULT_CANVAS } from "../model/types";
import { applyCommand, type Command } from "./commands";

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
  camera3d: Camera3d;
  showLabels: boolean;
  notices: Notice[];

  dispatch: (cmd: Command, options?: DispatchOptions) => void;
  undo: () => void;
  redo: () => void;
  select: (selection: Selection | null) => void;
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

export const emptyScene = (): Scene => ({ canvas: { ...DEFAULT_CANVAS }, people: [], reference: null });

let noticeId = 0;

export const createEditorStore = () =>
  create<EditorState>()((set, get) => ({
    scene: emptyScene(),
    past: [],
    future: [],
    lastCoalesce: null,
    selection: null,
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
        selection: validSelection(get().selection, next),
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
        selection: validSelection(get().selection, prev),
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
        selection: validSelection(get().selection, next),
      });
    },
    select: (selection) => set({ selection, lastCoalesce: null }),
    setCamera: (camera3d) => set({ camera3d }),
    setShowLabels: (showLabels) => set({ showLabels }),
    notify: (kind, text) => set({ notices: [...get().notices, { id: ++noticeId, kind, text }] }),
    dismissNotice: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
    loadProject: (project, fresh = false) => {
      const { camera3d, ...scene } = project;
      if (fresh) {
        set({ scene, past: [], future: [], lastCoalesce: null, selection: null, camera3d });
      } else {
        get().dispatch({ type: "replaceScene", scene });
        set({ camera3d, selection: null });
      }
    },
    addPeople: (people) => {
      if (people.length === 0) return;
      // Imported names may clash with people already in the scene.
      const named: Person[] = [];
      for (const p of people) named.push({ ...p, name: nextPersonName([...get().scene.people, ...named]) });
      get().dispatch({ type: "addPeople", people: named });
      set({ selection: { personId: named[0].id, point: null } });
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
      set({ selection: { personId: moved.id, point: null } });
    },
    deletePerson: (personId) => get().dispatch({ type: "deletePerson", personId }),
  }));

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
