import { IDBFactory } from "fake-indexeddb";
import { serializeProject } from "../io/project";
import { flat, standingPerson, STANDING } from "../test/fixtures";
import { loadFolders, readPoseFiles, ROOT_CATEGORY, saveFolder, scanFolder, useUserFolders } from "./userFolders";

const pose = JSON.stringify({ canvas_width: 768, canvas_height: 768, people: [{ pose_keypoints_2d: flat(STANDING) }] });
const pair = JSON.stringify([
  { canvas_width: 512, canvas_height: 512, people: [{ pose_keypoints_2d: flat(STANDING) }] },
  { people: [{ pose_keypoints_2d: flat(STANDING) }, { pose_keypoints_2d: flat(STANDING) }] },
]);
const project = serializeProject({
  name: "pose", canvas: { width: 300, height: 400 },
  people: [standingPerson()],
  reference: null,
  camera3d: { yaw: 0, pitch: 0, distance: 1 },
});

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  useUserFolders.setState({ folders: [], loaded: false });
});

describe("scanFolder", () => {
  test("one template per pose, categories from subfolders, bad files listed", () => {
    const { folder, skipped } = scanFolder(
      [
        { path: "My poses/standing/b.json", text: pose },
        { path: "My poses/a.json", text: pose },
        { path: "My poses/duo/pair.json", text: pair },
        { path: "My poses/saved.openpose-project.json", text: project },
        { path: "My poses/notes.txt", text: "hello" },
        { path: "My poses/broken.json", text: "{nope" },
        { path: "My poses/empty.json", text: JSON.stringify({ people: [] }) },
      ],
      "2026-12-11",
    );
    expect(folder.name).toBe("My poses");
    expect(folder.added).toBe("2026-12-11");
    expect(folder.templates.map((t) => [t.name, t.category])).toEqual([
      ["a", ROOT_CATEGORY],
      ["pair 1", "duo"],
      ["pair 2", "duo"],
      ["saved.openpose-project", ROOT_CATEGORY],
      ["b", "standing"],
    ]);
    const [a, p1, p2, saved] = folder.templates;
    expect(a.canvas).toEqual({ width: 768, height: 768 });
    expect(a.collection).toBe(`user:${folder.id}`);
    expect(p1.people).toHaveLength(1);
    expect(p2.people).toHaveLength(2);
    expect(p2.canvas).toEqual({ width: 512, height: 512 });
    expect(saved.canvas).toEqual({ width: 300, height: 400 });
    expect(Object.keys(a.people[0]).sort()).toEqual(["body", "face", "leftHand", "rightHand"]);
    expect(skipped).toEqual(["broken.json"]);
    expect(new Set(folder.templates.map((t) => t.id)).size).toBe(5);
  });

  test("a single file without a folder, and an empty pick", () => {
    expect(scanFolder([{ path: "x.json", text: JSON.stringify({ people: [{}] }) }]).folder.templates[0].canvas).toEqual({
      width: 512,
      height: 512,
    });
    expect(scanFolder([]).folder.name).toBe("Folder");
  });
});

describe("user folders store", () => {
  test("adds, keeps across visits and removes folders", async () => {
    const result = await useUserFolders.getState().add([{ path: "Mine/a.json", text: pose }]);
    expect(result.saved).toBe(true);
    expect(useUserFolders.getState().folders).toHaveLength(1);
    expect(await loadFolders()).toHaveLength(1);

    useUserFolders.setState({ folders: [], loaded: false });
    await useUserFolders.getState().load();
    await useUserFolders.getState().load();
    expect(useUserFolders.getState().folders[0].name).toBe("Mine");

    await useUserFolders.getState().remove(useUserFolders.getState().folders[0].id);
    expect(useUserFolders.getState().folders).toEqual([]);
    expect(await loadFolders()).toEqual([]);
  });

  test("a folder without poses is not added; storage failures are reported", async () => {
    expect((await useUserFolders.getState().add([{ path: "E/x.json", text: "[]" }])).folder.templates).toEqual([]);
    expect(useUserFolders.getState().folders).toEqual([]);
    const original = globalThis.indexedDB;
    // @ts-expect-error simulating a browser without IndexedDB
    delete globalThis.indexedDB;
    const r = await useUserFolders.getState().add([{ path: "M/a.json", text: pose }]);
    expect(r.saved).toBe(false);
    expect(useUserFolders.getState().folders).toHaveLength(1);
    await useUserFolders.getState().remove(r.folder.id);
    useUserFolders.setState({ loaded: false });
    await useUserFolders.getState().load();
    expect(useUserFolders.getState().folders).toEqual([]);
    globalThis.indexedDB = original;
  });

  test("readPoseFiles keeps JSON files and their folder paths", async () => {
    const f = new File([pose], "a.json");
    Object.defineProperty(f, "webkitRelativePath", { value: "Dir/a.json" });
    const files = await readPoseFiles([f, new File(["x"], "b.png"), new File([pose], "c.JSON")]);
    expect(files.map((x) => x.path)).toEqual(["Dir/a.json", "c.JSON"]);
  });

  test("a folder added while saved folders load is kept", async () => {
    await saveFolder(scanFolder([{ path: "Old/a.json", text: pose }]).folder);
    const loading = useUserFolders.getState().load();
    await useUserFolders.getState().add([{ path: "New/a.json", text: pose }]);
    await loading;
    expect(useUserFolders.getState().folders.map((f) => f.name).sort()).toEqual(["New", "Old"]);
  });
});
