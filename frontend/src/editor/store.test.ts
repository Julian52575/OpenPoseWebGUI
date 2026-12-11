import { standingPerson } from "../test/fixtures";
import { createEditorStore, currentProject, emptyScene, findPerson } from "./store";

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
