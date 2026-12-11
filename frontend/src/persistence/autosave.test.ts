import { IDBFactory } from "fake-indexeddb";
import { standingPerson } from "../test/fixtures";
import { clearProject, createAutosaver, loadProject, saveProject } from "./autosave";

const project = () => ({
  name: "pose", canvas: { width: 512, height: 768 },
  people: [standingPerson()],
  reference: null,
  camera3d: { yaw: 0, pitch: 0, distance: 1000 },
});

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("autosave", () => {
  test("saves, restores and clears", async () => {
    expect(await loadProject()).toBeNull();
    const p = project();
    await saveProject(p);
    expect(await loadProject()).toEqual(p);
    await clearProject();
    expect(await loadProject()).toBeNull();
  });

  test("an unreadable save restores nothing", async () => {
    await saveProject({ ...project(), canvas: { width: -1, height: 0 } });
    expect(await loadProject()).toBeNull();
  });

  test("debounces to the last project", async () => {
    vi.useFakeTimers();
    try {
      const saver = createAutosaver(() => undefined, 100);
      const a = project();
      const b = { ...project(), canvas: { width: 1, height: 1 } };
      saver.schedule(a);
      saver.schedule(b);
      await vi.advanceTimersByTimeAsync(150);
      vi.useRealTimers();
      await saver.flush();
      expect((await loadProject())?.canvas).toEqual({ width: 1, height: 1 });
      saver.schedule(a);
      saver.cancel();
      await saver.flush();
      expect((await loadProject())?.canvas).toEqual({ width: 1, height: 1 });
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
    saver.schedule(project());
    await saver.flush();
    saver.schedule(project());
    await saver.flush();
    expect(onError).toHaveBeenCalledTimes(1);
    await expect(loadProject()).rejects.toThrow(/not available/);
    globalThis.indexedDB = original;
    saver.schedule(project());
    await saver.flush();
    saver.schedule(project());
    // @ts-expect-error again
    delete globalThis.indexedDB;
    await saver.flush();
    expect(onError).toHaveBeenCalledTimes(2);
    globalThis.indexedDB = original;
  });
});
