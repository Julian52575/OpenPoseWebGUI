import { standingPerson } from "../test/fixtures";
import { createEditorStore, currentProject, emptyScene, findPerson, tabInfo, workspace } from "./store";

const setup = () => {
  const store = createEditorStore();
  const person = standingPerson();
  store.getState().dispatch({ type: "addPeople", people: [person] });
  return { store, id: person.id };
};

describe("editor store", () => {
  test("undo and redo every change", () => {
    const { store, id } = setup();
    const s = store.getState;
    s().dispatch({ type: "renamePerson", personId: id, name: "A" });
    s().dispatch({ type: "renamePerson", personId: id, name: "B" });
    expect(s().past).toHaveLength(3);
    s().undo();
    expect(s().scene.people[0].name).toBe("A");
    s().undo();
    s().undo();
    expect(s().scene.people).toEqual([]);
    s().undo(); // nothing left: no-op
    s().redo();
    s().redo();
    expect(s().scene.people[0].name).toBe("A");
    s().dispatch({ type: "renamePerson", personId: id, name: "C" });
    expect(s().future).toEqual([]);
    s().redo(); // nothing to redo
    expect(s().scene.people[0].name).toBe("C");
  });

  test("a drag is one undo step", () => {
    const { store, id } = setup();
    const s = store.getState;
    for (let x = 0; x < 10; x++) {
      s().dispatch({ type: "setPoint", personId: id, set: "body", index: 0, patch: { x } }, { coalesce: "drag-1" });
    }
    expect(s().past).toHaveLength(2);
    s().dispatch({ type: "setPoint", personId: id, set: "body", index: 0, patch: { x: 50 } }, { coalesce: "drag-2" });
    expect(s().past).toHaveLength(3);
    s().undo();
    expect(s().scene.people[0].body[0].x).toBe(9);
    s().undo();
    expect(s().scene.people[0].body[0].x).toBe(256);
  });

  test("commands that change nothing add no history", () => {
    const { store } = setup();
    store.getState().dispatch({ type: "deletePerson", personId: "nobody" });
    expect(store.getState().past).toHaveLength(1);
  });

  test("selection is dropped when its person disappears, and its point when absent", () => {
    const { store, id } = setup();
    const s = store.getState;
    s().select({ personId: id, point: { set: "leftHand", index: 2 } });
    s().dispatch({ type: "renamePerson", personId: id, name: "x" });
    expect(s().selection).toEqual({ personId: id, point: null });
    s().deletePerson(id);
    expect(s().selection).toBeNull();
    s().undo();
    s().select({ personId: id, point: null });
    s().redo();
    expect(s().selection).toBeNull();
  });

  test("duplicate offsets the copy and selects it", () => {
    const { store, id } = setup();
    const s = store.getState;
    s().duplicatePerson(id);
    s().duplicatePerson("nobody");
    const [a, b] = s().scene.people;
    expect(b.name).toBe("Person 1 copy");
    expect(b.body[0].x).toBe(a.body[0].x + 20);
    expect(s().selection?.personId).toBe(b.id);
  });

  test("addPeople names people after those in the scene", () => {
    const { store } = setup();
    store.getState().addPeople([standingPerson(), standingPerson()]);
    store.getState().addPeople([]);
    expect(store.getState().scene.people.map((p) => p.name)).toEqual(["Person 1", "Person 2", "Person 3"]);
  });

  test("loadProject: fresh clears history, otherwise it can be undone", () => {
    const { store } = setup();
    const s = store.getState;
    const project = { ...emptyScene(), camera3d: { yaw: 1, pitch: 0, distance: 5 } };
    s().loadProject(project);
    expect(s().scene.people).toEqual([]);
    expect(s().camera3d.yaw).toBe(1);
    s().undo();
    expect(s().scene.people).toHaveLength(1);
    s().loadProject(project, true);
    expect(s().past).toEqual([]);
    expect(currentProject(s()).camera3d.distance).toBe(5);
  });

  test("notices, labels, camera and lookups", () => {
    const { store, id } = setup();
    const s = store.getState;
    s().notify("error", "boom");
    expect(s().notices).toHaveLength(1);
    s().dismissNotice(s().notices[0].id);
    expect(s().notices).toEqual([]);
    s().setShowLabels(true);
    expect(s().showLabels).toBe(true);
    s().setCamera({ yaw: 2, pitch: 1, distance: 3 });
    expect(s().camera3d.yaw).toBe(2);
    expect(findPerson(s(), id)?.id).toBe(id);
    expect(findPerson(s(), undefined)).toBeUndefined();
  });

  test("Shift+click selection: toggling builds and shrinks a group", () => {
    const { store, id } = setup();
    const s = store.getState;
    s().select({ personId: id, point: { set: "body", index: 0 } });
    expect(s().selectedNodes).toEqual([{ personId: id, set: "body", index: 0 }]);
    s().toggleNode({ personId: id, set: "body", index: 4 });
    s().toggleNode({ personId: id, set: "body", index: 7 });
    expect(s().selectedNodes).toHaveLength(3);
    expect(s().selection).toEqual({ personId: id, point: { set: "body", index: 7 } });
    s().toggleNode({ personId: id, set: "body", index: 7 });
    expect(s().selection?.point).toEqual({ set: "body", index: 4 });
    s().toggleNode({ personId: id, set: "body", index: 4 });
    s().toggleNode({ personId: id, set: "body", index: 0 });
    expect(s().selectedNodes).toEqual([]);
    expect(s().selection).toEqual({ personId: id, point: null });
  });

  test("a plain selection or a deleted person resets the group", () => {
    const { store, id } = setup();
    const s = store.getState;
    s().toggleNode({ personId: id, set: "body", index: 1 });
    s().toggleNode({ personId: id, set: "body", index: 2 });
    s().select({ personId: id, point: null });
    expect(s().selectedNodes).toEqual([]);
    s().toggleNode({ personId: id, set: "body", index: 1 });
    s().deletePerson(id);
    expect(s().selectedNodes).toEqual([]);
  });
});

describe("tabs", () => {
  const project = (name: string) => ({ ...emptyScene(), name, people: [standingPerson()], camera3d: { yaw: 0, pitch: 0, distance: 900 } });

  test("each tab keeps its own scene, history, selection and camera", () => {
    const s = createEditorStore();
    s.getState().addPeople([standingPerson()]);
    s.getState().setCamera({ yaw: 1, pitch: 0, distance: 10 });
    const first = s.getState().activeTab;
    s.getState().newTab();
    expect(s.getState().scene.people).toEqual([]);
    expect(s.getState().past).toEqual([]);
    expect(s.getState().selection).toBeNull();
    expect(s.getState().camera3d.yaw).toBe(0);
    s.getState().newTab(project("b"));
    expect(s.getState().scene.name).toBe("b");
    expect(s.getState().camera3d.distance).toBe(900);
    s.getState().switchTab(first);
    expect(s.getState().scene.people).toHaveLength(1);
    expect(s.getState().camera3d.yaw).toBe(1);
    expect(s.getState().selection).not.toBeNull();
    s.getState().undo();
    expect(s.getState().scene.people).toEqual([]);
    expect(tabInfo(s.getState()).map((t) => [t.name, t.hasContent])).toEqual([
      ["pose", false],
      ["pose", false],
      ["b", true],
    ]);
    // New tabs open next to the active one.
    s.getState().newTab(project("c"));
    expect(tabInfo(s.getState()).map((t) => t.name)).toEqual(["pose", "c", "pose", "b"]);
    const before = s.getState();
    s.getState().switchTab("nope");
    s.getState().switchTab(s.getState().activeTab);
    expect(s.getState()).toBe(before);
  });

  test("closing picks the tab to the right, else the left; the last one is replaced", () => {
    const s = createEditorStore();
    const [a] = s.getState().tabs;
    s.getState().newTab(project("b"));
    s.getState().newTab(project("c"));
    const [, b, c] = s.getState().tabs;
    s.getState().switchTab(b);
    s.getState().closeTab(b);
    expect(s.getState().activeTab).toBe(c);
    expect(s.getState().scene.name).toBe("c");
    s.getState().closeTab(a);
    expect(s.getState().tabs).toEqual([c]);
    expect(s.getState().stash).toEqual({});
    s.getState().newTab(project("d"));
    s.getState().closeTab(s.getState().activeTab);
    expect(s.getState().scene.name).toBe("c");
    s.getState().closeTab("nope");
    s.getState().closeTab(c);
    expect(s.getState().tabs).toHaveLength(1);
    expect(s.getState().tabs[0]).not.toBe(c);
    expect(s.getState().scene.people).toEqual([]);
  });

  test("workspaces load, clamp the active tab, and round-trip", () => {
    const s = createEditorStore();
    s.getState().loadWorkspace([], 0);
    expect(s.getState().tabs).toHaveLength(1);
    s.getState().loadWorkspace([project("a"), project("b")], 7);
    expect(s.getState().scene.name).toBe("b");
    expect(workspace(s.getState())).toMatchObject({ projects: [{ name: "a" }, { name: "b" }], active: 1 });
    s.getState().loadWorkspace([project("a"), project("b")], -2);
    expect(workspace(s.getState()).active).toBe(0);
  });

  test("re-rendering from the camera is one undo step and resets the camera to the front", () => {
    const s = createEditorStore();
    s.getState().addPeople([standingPerson()]);
    const before = s.getState().scene;
    s.getState().setCamera({ yaw: Math.PI, pitch: 0.2, distance: 700, target: { x: 10, y: 0, z: 0 } });
    s.getState().applyCameraView();
    expect(s.getState().camera3d).toEqual({ yaw: 0, pitch: 0, distance: 1000 });
    expect(s.getState().scene).not.toBe(before);
    s.getState().undo();
    expect(s.getState().scene).toBe(before);
  });

  test("guessing depth is one undo step and names the people it could not read", () => {
    const s = createEditorStore();
    s.getState().guessDepth();
    expect(s.getState().notices).toEqual([]);
    const headless = standingPerson();
    headless.body[1] = { x: 0, y: 0, z: 0, c: 0 };
    s.getState().addPeople([standingPerson(), headless]);
    const before = s.getState().scene;
    s.getState().guessDepth();
    expect(s.getState().scene.people[0].body.some((k) => k.z !== 0)).toBe(true);
    expect(s.getState().scene.people[1]).toBe(before.people[1]);
    expect(s.getState().notices.map((n) => n.kind)).toEqual(["info", "warning"]);
    expect(s.getState().notices[1].text).toMatch(/^No depth for Person 2:/);
    s.getState().undo();
    expect(s.getState().scene).toBe(before);
  });

  test("switching or closing tabs hands the 3D view a new camera object to move to", () => {
    const s = createEditorStore();
    const orbit = { yaw: 1, pitch: 0, distance: 10 };
    s.getState().setCamera(orbit);
    const first = s.getState().activeTab;
    s.getState().newTab();
    s.getState().switchTab(first);
    expect(s.getState().camera3d).toEqual(orbit);
    expect(s.getState().camera3d).not.toBe(orbit);
    const back = s.getState().camera3d;
    // Only the first tab left of the active one: closing it returns there.
    for (const t of s.getState().tabs.slice(1)) s.getState().closeTab(t);
    s.getState().newTab();
    s.getState().closeTab(s.getState().activeTab);
    expect(s.getState().camera3d).toEqual(orbit);
    expect(s.getState().camera3d).not.toBe(back);
  });
});
