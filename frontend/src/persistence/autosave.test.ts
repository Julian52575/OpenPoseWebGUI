import { IDBFactory } from "fake-indexeddb";
import { toProjectFile } from "../io/project";
import { standingPerson } from "../test/fixtures";
import { run } from "./db";
import { createAutosaver, loadWorkspace, saveWorkspace } from "./autosave";

const project = (name = "pose") => ({
  name,
  canvas: { width: 512, height: 768 },
  people: [standingPerson()],
  reference: null,
  camera3d: { yaw: 0, pitch: 0, distance: 1000 },
});
const one = (p = project()) => ({ projects: [p], active: 0 });

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("autosave", () => {
  test("saves and restores every tab", async () => {
    expect(await loadWorkspace()).toBeNull();
    const w = { projects: [project("a"), project("b")], active: 1 };
    await saveWorkspace(w);
    expect(await loadWorkspace()).toEqual(w);
  });

  test("unreadable tabs are dropped and the active index follows", async () => {
    const bad = { ...project("bad"), canvas: { width: -1, height: 0 } };
    await saveWorkspace({ projects: [bad, project("a"), project("b")], active: 2 });
    expect(await loadWorkspace()).toMatchObject({ projects: [{ name: "a" }, { name: "b" }], active: 1 });
    await saveWorkspace({ projects: [bad], active: 0 });
    expect(await loadWorkspace()).toBeNull();
  });

  test("a save from before tabs becomes one tab", async () => {
    const old = project("old");
    await run("autosave", "readwrite", (s) => s.put(toProjectFile(old), "current"));
    expect(await loadWorkspace()).toEqual(one(old));
    await run("autosave", "readwrite", (s) => s.put({ nonsense: true }, "current"));
    expect(await loadWorkspace()).toBeNull();
  });

  test("debounces to the last workspace", async () => {
    vi.useFakeTimers();
    try {
      const saver = createAutosaver(() => undefined, 100);
      const a = one();
      const b = one({ ...project(), canvas: { width: 1, height: 1 } });
      saver.schedule(a);
      saver.schedule(b);
      await vi.advanceTimersByTimeAsync(150);
      vi.useRealTimers();
      await saver.flush();
      expect((await loadWorkspace())?.projects[0].canvas).toEqual({ width: 1, height: 1 });
      saver.schedule(a);
      saver.cancel();
      await saver.flush();
      expect((await loadWorkspace())?.projects[0].canvas).toEqual({ width: 1, height: 1 });
    } finally {
      vi.useRealTimers();
    }
  });

  test("reports storage failures once per streak", async () => {
    const original = globalThis.indexedDB;
    // @ts-expect-error simulating a browser without IndexedDB
    delete globalThis.indexedDB;
    const onError = vi.fn();
    const saver = createAutosaver(onError, 0);
    saver.schedule(one());
    await saver.flush();
    saver.schedule(one());
    await saver.flush();
    expect(onError).toHaveBeenCalledTimes(1);
    await expect(loadWorkspace()).rejects.toThrow(/not available/);
    globalThis.indexedDB = original;
    saver.schedule(one());
    await saver.flush();
    saver.schedule(one());
    // @ts-expect-error again
    delete globalThis.indexedDB;
    await saver.flush();
    expect(onError).toHaveBeenCalledTimes(2);
    globalThis.indexedDB = original;
  });
});
