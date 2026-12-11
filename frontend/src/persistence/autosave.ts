import { parseProject, toProjectFile } from "../io/project";
import type { Project } from "../model/types";
import { run } from "./db";

const STORE = "autosave";
const KEY = "workspace";
/** Where versions before tabs kept their single project. */
const LEGACY_KEY = "current";
const FORMAT = "openpose-web-workspace";
export const AUTOSAVE_DELAY_MS = 500;

/** Every open tab, in order, and which one is active. */
export interface Workspace {
  projects: Project[];
  active: number;
}

export const saveWorkspace = (w: Workspace): Promise<unknown> =>
  run(STORE, "readwrite", (s) =>
    s.put({ format: FORMAT, version: 1, active: w.active, tabs: w.projects.map(toProjectFile) }, KEY),
  );

function readProject(data: unknown): Project | null {
  try {
    return parseProject(data);
  } catch {
    return null;
  }
}

/** The saved tabs, or null if there are none. Unreadable tabs are dropped. */
export async function loadWorkspace(): Promise<Workspace | null> {
  const data = (await run(STORE, "readonly", (s) => s.get(KEY))) as
    | { format?: unknown; active?: unknown; tabs?: unknown }
    | undefined;
  if (data?.format === FORMAT && Array.isArray(data.tabs)) {
    const read = data.tabs.map(readProject);
    const projects = read.filter((p): p is Project => p !== null);
    if (projects.length === 0) return null;
    const active = typeof data.active === "number" ? data.active : 0;
    // Dropped tabs before the active one shift it left.
    const shift = read.slice(0, active).filter((p) => p === null).length;
    return { projects, active: Math.min(Math.max(0, active - shift), projects.length - 1) };
  }
  const legacy = await run(STORE, "readonly", (s) => s.get(LEGACY_KEY));
  const project = legacy === undefined ? null : readProject(legacy);
  return project ? { projects: [project], active: 0 } : null;
}

/**
 * Debounces saves: `schedule` after each change, the last workspace is written
 * `delay` ms later. `onError` fires once per failure streak.
 */
export function createAutosaver(onError: (e: unknown) => void, delay = AUTOSAVE_DELAY_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failed = false;
  let pending: Workspace | null = null;
  const flush = async () => {
    timer = undefined;
    const p = pending;
    pending = null;
    if (!p) return;
    try {
      await saveWorkspace(p);
      failed = false;
    } catch (e) {
      if (!failed) onError(e);
      failed = true;
    }
  };
  return {
    schedule(workspace: Workspace) {
      pending = workspace;
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delay);
    },
    flush,
    cancel() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      pending = null;
    },
  };
}
