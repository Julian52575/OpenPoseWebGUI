import { parseProject, toProjectFile } from "../io/project";
import type { Project } from "../model/types";
import { run } from "./db";

const STORE = "autosave";
const KEY = "current";
export const AUTOSAVE_DELAY_MS = 500;

export const saveProject = (project: Project): Promise<unknown> =>
  run(STORE, "readwrite", (s) => s.put(toProjectFile(project), KEY));

/** The saved project, or null if there is none or it cannot be read. */
export async function loadProject(): Promise<Project | null> {
  const data = await run(STORE, "readonly", (s) => s.get(KEY));
  if (data === undefined) return null;
  try {
    return parseProject(data);
  } catch {
    return null;
  }
}

export const clearProject = (): Promise<unknown> => run(STORE, "readwrite", (s) => s.delete(KEY));

/**
 * Debounces saves: `schedule` after each change, the last project is written
 * `delay` ms later. `onError` fires once per failure streak.
 */
export function createAutosaver(onError: (e: unknown) => void, delay = AUTOSAVE_DELAY_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failed = false;
  let pending: Project | null = null;
  const flush = async () => {
    timer = undefined;
    const p = pending;
    pending = null;
    if (!p) return;
    try {
      await saveProject(p);
      failed = false;
    } catch (e) {
      if (!failed) onError(e);
      failed = true;
    }
  };
  return {
    schedule(project: Project) {
      pending = project;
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
