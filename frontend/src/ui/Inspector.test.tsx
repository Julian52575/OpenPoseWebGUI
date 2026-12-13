import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEditor } from "../editor/store";
import { BODY } from "../model/skeleton";
import { expectNoA11yViolations } from "../test/axe";
import { standingPerson } from "../test/fixtures";
import { resetStores } from "../test/resetStore";
import Inspector from "./Inspector";
import PeoplePanel from "./PeoplePanel";

function setup() {
  resetStores();
  const person = standingPerson();
  useEditor.getState().addPeople([person]);
  const user = userEvent.setup();
  render(
    <main>
      <PeoplePanel onAdd={() => undefined} />
      <Inspector />
    </main>,
  );
  return { user, id: person.id, get: () => useEditor.getState().scene.people[0] };
}

describe("Inspector", () => {
  test("shows a hint without a selection", async () => {
    resetStores();
    render(<main><Inspector /></main>);
    expect(screen.getByText(/Click a bone to select a person/)).toBeInTheDocument();
    await expectNoA11yViolations();
  });

  test("acts on the whole person", async () => {
    const { user, get } = setup();
    await expectNoA11yViolations();
    const nose = get().body[0];
    await user.click(screen.getByRole("button", { name: "Larger" }));
    expect(get().body[0].y).toBeLessThan(nose.y);
    await user.click(screen.getByRole("button", { name: "Smaller" }));
    expect(get().body[0].y).toBeCloseTo(nose.y);
    await user.click(screen.getByRole("button", { name: "Rotate +15°" }));
    await user.click(screen.getByRole("button", { name: "Rotate −15°" }));
    expect(get().body[0].x).toBeCloseTo(nose.x);
    await user.click(screen.getByRole("button", { name: "Mirror" }));
    // The left wrist (x 322) lands where the right one was.
    expect(get().body[BODY.rWrist].x).toBeCloseTo(190, 0);
    await user.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(screen.getByRole("button", { name: "Person 1 copy" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(useEditor.getState().scene.people).toHaveLength(1);
  });

  test("renaming is one undo step", async () => {
    const { user, get } = setup();
    const name = screen.getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Ada");
    expect(get().name).toBe("Ada");
    expect(screen.getByRole("button", { name: "Ada" })).toBeInTheDocument();
    useEditor.getState().undo();
    expect(get().name).toBe("Person 1");
  });

  test("hand and face checkboxes create parts from the default templates", async () => {
    const { user, get } = setup();
    const left = screen.getByRole("checkbox", { name: "Left hand" });
    expect(left).not.toBeChecked();
    await user.click(left);
    expect(left).toBeChecked();
    expect(get().leftHand).toHaveLength(21);
    await user.click(screen.getByRole("checkbox", { name: "Face" }));
    expect(get().face).toHaveLength(70);
    // Ticked parts appear in the point picker.
    expect(screen.getByRole("group", { name: "Left hand" })).toBeInTheDocument();
    await user.click(left);
    expect(get().leftHand).toHaveLength(21);
    expect(screen.queryByRole("group", { name: "Left hand" })).not.toBeInTheDocument();
  });

  test("a selected point shows its name, x, y and z, all editable, and can be hidden", async () => {
    const { user, get } = setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Point" }), "R wrist");
    expect(screen.getByText("R wrist", { selector: "p" })).toBeInTheDocument();
    const x = screen.getByRole("spinbutton", { name: "x" });
    expect(x).toHaveValue(190);
    await user.clear(x);
    await user.type(x, "200");
    expect(get().body[BODY.rWrist].x).toBe(200);
    await user.tab();
    expect(x).toHaveValue(200);
    const z = screen.getByRole("spinbutton", { name: "z" });
    await user.clear(z);
    await user.type(z, "-40");
    expect(get().body[BODY.rWrist].z).toBe(-40);
    expect(screen.getByRole("slider", { name: "Depth" })).toHaveValue("-40");
    await expectNoA11yViolations();

    await user.click(screen.getByRole("button", { name: "Hide point" }));
    expect(get().body[BODY.rWrist].c).toBe(0);
    expect(screen.getByRole("option", { name: "R wrist (hidden)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show point" }));
    expect(get().body[BODY.rWrist].c).toBe(1);

    await user.selectOptions(screen.getByRole("combobox", { name: "Point" }), "None (whole person)");
    expect(screen.queryByRole("spinbutton", { name: "x" })).not.toBeInTheDocument();
  });

  test("the depth slider sets z", async () => {
    const { get } = setup();
    useEditor.getState().select({ personId: get().id, point: { set: "body", index: 0 } });
    const slider = await screen.findByRole("slider", { name: "Depth" });
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: "120" } });
    fireEvent.change(slider, { target: { value: "150" } });
    expect(get().body[0].z).toBe(150);
    useEditor.getState().undo();
    expect(get().body[0].z).toBe(0);
  });

  test("a group selection can be hidden at once", async () => {
    const { user, id, get } = setup();
    expect(screen.getByText(/Shift\+click points on the canvas/)).toBeInTheDocument();
    useEditor.getState().toggleNode({ personId: id, set: "body", index: 3 });
    useEditor.getState().toggleNode({ personId: id, set: "body", index: 4 });
    expect(await screen.findByText("2 points selected")).toBeInTheDocument();
    await expectNoA11yViolations();
    await user.click(screen.getByRole("button", { name: "Hide 2 points" }));
    expect(get().body[3].c).toBe(0);
    expect(get().body[4].c).toBe(0);
  });

  test("shows which way the person faces and turns them around", async () => {
    const { user, get } = setup();
    expect(screen.getByText("Facing the camera: the AI draws the front.")).toBeInTheDocument();
    const before = get().body;
    await user.click(screen.getByRole("button", { name: "Turn around (front ↔ back)" }));
    expect(screen.getByText("Facing away: the AI draws the back.")).toBeInTheDocument();
    expect(get().body[BODY.lWrist]).toEqual(before[BODY.rWrist]);
    act(() => useEditor.getState().undo());
    expect(screen.getByText("Facing the camera: the AI draws the front.")).toBeInTheDocument();
  });

  test("rotates the selected bone about three axes, and resets depth", async () => {
    const { user, get, id } = setup();
    act(() => useEditor.getState().select({ personId: id, point: { set: "body", index: BODY.rWrist } }));
    await expectNoA11yViolations();
    const elbow = get().body[BODY.rElbow];
    expect(screen.getByRole("button", { name: "Point depth to 0" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Swing (y) +15°" }));
    expect(get().body[BODY.rWrist].z).not.toBeCloseTo(0);
    expect(get().body[BODY.rElbow]).toEqual(elbow);
    await user.click(screen.getByRole("button", { name: "Point depth to 0" }));
    expect(get().body[BODY.rWrist].z).toBe(0);
    const x = get().body[BODY.rWrist].x;
    await user.click(screen.getByRole("button", { name: "Roll (z) −15°" }));
    expect(get().body[BODY.rWrist].x).not.toBeCloseTo(x);
    await user.click(screen.getByRole("button", { name: "Tilt (x) +15°" }));
    expect(get().body[BODY.rWrist].z).not.toBeCloseTo(0);
    await user.click(screen.getByRole("button", { name: "Depth to 0" }));
    expect(get().body.every((k) => k.z === 0)).toBe(true);
  });

  test("face points have no bone to rotate", () => {
    const { id } = setup();
    act(() => {
      useEditor.getState().dispatch({ type: "setEditPart", personId: id, part: "face", enabled: true });
      useEditor.getState().select({ personId: id, point: { set: "face", index: 3 } });
    });
    expect(screen.queryByRole("group", { name: "Rotate bone" })).not.toBeInTheDocument();
  });
});

