import { create } from "zustand";
import { ImportError } from "../io/openpose";
import { importText } from "../io/importText";
import { newId } from "../model/person";
import type { Person } from "../model/types";
import { SET_NAMES } from "../model/types";
import { keepOnHotUpdate } from "../editor/hmr";
import { run } from "../persistence/db";
import type { PoseTemplate } from "./templates";

/** A folder of pose files the user added; a snapshot kept in IndexedDB. */
export interface UserFolder {
  id: string;
  name: string;
  added: string;
  templates: PoseTemplate[];
}

export interface PoseFile {
  /** Path inside the picked folder, starting with the folder's name (webkitRelativePath). */
  path: string;
  text: string;
}

export interface FolderScan {
  folder: UserFolder;
  skipped: string[];
}

export const ROOT_CATEGORY = "top level";

/**
 * Turns the JSON files of a folder into templates: one per pose, so a
 * multi-pose file (sd-webui-openpose-editor array) gives several. Files that
 * are not poses are skipped and listed.
 */
export function scanFolder(files: readonly PoseFile[], added = new Date().toISOString().slice(0, 10)): FolderScan {
  const id = newId();
  const name = files[0]?.path.split("/")[0] || "Folder";
  const templates: PoseTemplate[] = [];
  const skipped: string[] = [];
  const sorted = [...files]
    .filter((f) => f.path.toLowerCase().endsWith(".json"))
    .sort((a, b) => a.path.localeCompare(b.path));
  for (const file of sorted) {
    const parts = file.path.split("/");
    const inner = parts.length > 1 ? parts.slice(1) : parts;
    const category = inner.length > 1 ? inner.slice(0, -1).join("/") : ROOT_CATEGORY;
    const base = inner.at(-1)!.replace(/\.json$/i, "");
    try {
      const imported = importText(file.text);
      const poses =
        imported.kind === "project"
          ? [{ canvas: imported.project.canvas, people: imported.project.people }]
          : splitPoses(file.text, imported.canvas, imported.people);
      poses.forEach((pose, i) => {
        if (pose.people.length === 0) return;
        templates.push({
          id: `user-${id}-${templates.length}`,
          name: poses.length > 1 ? `${base} ${i + 1}` : base,
          category,
          collection: `user:${id}`,
          canvas: pose.canvas ?? { width: 512, height: 512 },
          people: pose.people.map((p) => Object.fromEntries(SET_NAMES.map((s) => [s, p[s]])) as PoseTemplate["people"][number]),
        });
      });
    } catch (e) {
      if (!(e instanceof ImportError)) throw e;
      skipped.push(inner.join("/"));
    }
  }
  return { folder: { id, name, added, templates }, skipped };
}

type Pose = { canvas: PoseTemplate["canvas"] | null; people: Person[] };

/** An array file holds several poses; keep each one's people together. */
function splitPoses(text: string, canvas: Pose["canvas"], people: Pose["people"]): Pose[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) return [{ canvas, people }];
  const out: Pose[] = [];
  let at = 0;
  for (const pose of data as { people: unknown[]; canvas_width?: number; canvas_height?: number }[]) {
    const n = pose.people.length;
    const size =
      typeof pose.canvas_width === "number" && typeof pose.canvas_height === "number"
        ? { width: pose.canvas_width, height: pose.canvas_height }
        : canvas;
    out.push({ canvas: size, people: people.slice(at, at + n) });
    at += n;
  }
  return out;
}

const FOLDERS = "folders";

export const saveFolder = (f: UserFolder) => run(FOLDERS, "readwrite", (s) => s.put(f, f.id));
export const deleteFolder = (id: string) => run(FOLDERS, "readwrite", (s) => s.delete(id));
export const loadFolders = () =>
  run<UserFolder[]>(FOLDERS, "readonly", (s) => s.getAll() as IDBRequest<UserFolder[]>).then((all) =>
    all.sort((a, b) => a.name.localeCompare(b.name)),
  );

interface FoldersState {
  folders: UserFolder[];
  loaded: boolean;
  /** Reads saved folders once; storage errors leave the list empty. */
  load: () => Promise<void>;
  /** Scans and adds a folder; saving is best effort, so a folder still works for this visit. */
  add: (files: readonly PoseFile[]) => Promise<FolderScan & { saved: boolean }>;
  remove: (id: string) => Promise<void>;
}

export const useUserFolders = create<FoldersState>()((set, get) => ({
  folders: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const saved = await loadFolders().catch((): UserFolder[] => []);
    // A folder added while this was loading must survive it.
    const added = get().folders.filter((f) => !saved.some((s) => s.id === f.id));
    set({ folders: [...saved, ...added], loaded: true });
  },
  add: async (files) => {
    const scan = scanFolder(files);
    let saved = true;
    if (scan.folder.templates.length > 0) {
      set({ folders: [...get().folders, scan.folder] });
      saved = await saveFolder(scan.folder).then(
        () => true,
        () => false,
      );
    }
    return { ...scan, saved };
  },
  remove: async (id) => {
    set({ folders: get().folders.filter((f) => f.id !== id) });
    await deleteFolder(id).catch(() => undefined);
  },
}));
keepOnHotUpdate(import.meta.hot, "userFolders", useUserFolders);

/** Reads picked files (from an `<input webkitdirectory>`), keeping only JSON. */
export async function readPoseFiles(files: Iterable<File>): Promise<PoseFile[]> {
  const json = [...files].filter((f) => f.name.toLowerCase().endsWith(".json"));
  return Promise.all(json.map(async (f) => ({ path: f.webkitRelativePath || f.name, text: await f.text() })));
}
