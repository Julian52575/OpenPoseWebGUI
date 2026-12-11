import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEditor } from "../editor/store";
import { flat, standingPerson, STANDING } from "../test/fixtures";
import { resetStores } from "../test/resetStore";
import CanvasEditor from "./CanvasEditor";
import { usePendingImport } from "./importRequest";

function setup() {
  resetStores();
  const person = standingPerson();
  useEditor.getState().addPeople([person]);
  const user = userEvent.setup();
  render(<CanvasEditor />);
  const canvas = screen.getByRole("application", { name: /Pose editor canvas/ });
  return { user, canvas, id: person.id, get: () => useEditor.getState().scene.people[0] };
}

function paste(target: Element, data: { text?: string; file?: File }) {
  const event = createEvent.paste(target);
  Object.defineProperty(event, "clipboardData", {
    value: {
      items: data.file ? [{ kind: "file", type: data.file.type, getAsFile: () => data.file }] : [],
      getData: () => data.text ?? "",
    },
  });
  fireEvent(target, event);
}

describe("CanvasEditor", () => {
  test("arrow keys nudge the selected point by 1 px, Shift by 10 px", async () => {
    const { user, canvas, id, get } = setup();
    useEditor.getState().select({ personId: id, point: { set: "body", index: 0 } });
    canvas.focus();
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(get().body[0]).toMatchObject({ x: 257, y: 131 });
    await user.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(get().body[0].x).toBe(247);
  });

  test("without a selected point, arrows move the whole person", async () => {
    const { user, canvas, id, get } = setup();
    useEditor.getState().select({ personId: id, point: null });
    canvas.focus();
    await user.keyboard("{ArrowUp}");
    expect(get().body[10].y).toBe(631);
  });

  test("Delete hides the point, then deletes the person; Escape deselects", async () => {
    const { user, canvas, id, get } = setup();
    useEditor.getState().select({ personId: id, point: { set: "body", index: 3 } });
    canvas.focus();
    await user.keyboard("{Delete}");
    expect(get().body[3].c).toBe(0);
    await user.keyboard("{Escape}");
    expect(useEditor.getState().selection).toBeNull();
    useEditor.getState().select({ personId: id, point: null });
    await user.keyboard("{Backspace}");
    expect(useEditor.getState().scene.people).toHaveLength(0);
  });

  test("pasting a JSON asks to replace or add; pasting garbage shows an error", () => {
    const { canvas } = setup();
    paste(canvas, { text: JSON.stringify({ people: [{ pose_keypoints_2d: flat(STANDING) }] }) });
    expect(usePendingImport.getState().pending?.kind).toBe("openpose");
    paste(canvas, { text: "not json" });
    expect(useEditor.getState().notices.at(-1)?.text).toMatch(/Invalid JSON/);
    paste(canvas, { text: "  " });
    expect(useEditor.getState().notices).toHaveLength(1);
  });

  test("pasting into an empty scene imports directly", () => {
    const { canvas, id } = setup();
    useEditor.getState().deletePerson(id);
    paste(canvas, { text: JSON.stringify({ people: [{ pose_keypoints_2d: flat(STANDING) }] }) });
    expect(useEditor.getState().scene.people).toHaveLength(1);
  });

  test("zoom buttons change the zoom level", async () => {
    const { user } = setup();
    const before = screen.getByRole("status", { name: "Zoom level" }).textContent;
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByRole("status", { name: "Zoom level" }).textContent).not.toBe(before);
    await user.click(screen.getByRole("button", { name: "Zoom out" }));
    await user.click(screen.getByRole("button", { name: "Fit" }));
  });

  test("a group of points moves and hides together", async () => {
    const { user, canvas, id, get } = setup();
    const s = useEditor.getState();
    s.select({ personId: id, point: { set: "body", index: 0 } });
    s.toggleNode({ personId: id, set: "body", index: 1 });
    canvas.focus();
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}{ArrowUp}");
    expect(get().body[0]).toMatchObject({ x: 266, y: 129 });
    expect(get().body[1]).toMatchObject({ x: 266, y: 189 });
    expect(get().body[2]).toMatchObject({ x: 206, y: 194 });
    await user.keyboard("{Delete}");
    expect(get().body[0].c).toBe(0);
    expect(get().body[1].c).toBe(0);
    expect(get().body[2].c).toBe(1);
  });
});
