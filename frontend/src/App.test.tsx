import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import App from "./App";
import { useEditor } from "./editor/store";
import { serializeProject } from "./io/project";
import { loadWorkspace, saveWorkspace } from "./persistence/autosave";
import { expectNoA11yViolations } from "./test/axe";
import { flat, standingPerson, STANDING } from "./test/fixtures";
import { resetStores } from "./test/resetStore";

const poseFile = (data: unknown, name = "pose.json") =>
  new File([JSON.stringify(data)], name, { type: "application/json" });
const onePose = { canvas_width: 512, canvas_height: 768, people: [{ pose_keypoints_2d: flat(STANDING) }] };

async function renderApp() {
  const user = userEvent.setup();
  const view = render(<App />);
  // Wait for the autosave restore to settle.
  await waitFor(() => expect(screen.getByRole("heading", { name: "People" })).toBeInTheDocument());
  await act(() => new Promise((r) => setTimeout(r, 0)));
  return { user, ...view };
}

async function openFile(user: ReturnType<typeof userEvent.setup>, file: File) {
  await user.upload(screen.getByLabelText("Open a pose JSON, project file or reference image"), file);
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetStores();
});

describe("App", () => {
  test("renders the editor and has no accessibility violations", async () => {
    await renderApp();
    expect(screen.getByRole("heading", { name: "OpenPose Editor" })).toBeInTheDocument();
    expect(screen.getByRole("application", { name: /Pose editor canvas/ })).toBeInTheDocument();
    expect(screen.getByText(/needs WebGL/)).toBeInTheDocument();
    await expectNoA11yViolations();
  });

  test("imports a JSON file into an empty scene", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose));
    expect(await screen.findByRole("button", { name: "Person 1" })).toHaveAttribute("aria-pressed", "true");
    expect(useEditor.getState().scene.canvas).toEqual({ width: 512, height: 768 });
    expect(screen.getByText("Imported 1 person.")).toBeInTheDocument();
  });

  test("asks to replace or add when the scene has people", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose));
    await screen.findByRole("button", { name: "Person 1" });
    await openFile(user, poseFile(onePose));
    const dialog = await screen.findByRole("dialog", { name: "Import" });
    await expectNoA11yViolations();
    await user.click(within(dialog).getByRole("button", { name: "Add to scene" }));
    expect(await screen.findByRole("button", { name: "Person 2" })).toBeInTheDocument();

    await openFile(user, poseFile(onePose));
    await user.click(await screen.findByRole("button", { name: "Replace scene" }));
    await waitFor(() => expect(useEditor.getState().scene.people).toHaveLength(1));

    await openFile(user, poseFile(onePose));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(useEditor.getState().scene.people).toHaveLength(1);
  });

  test("a broken file shows an error and leaves the scene untouched", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose));
    await screen.findByRole("button", { name: "Person 1" });
    const before = useEditor.getState().scene;
    await openFile(user, poseFile({ people: [{ pose_keypoints_2d: [1, 2] }] }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not a multiple of 3/);
    expect(useEditor.getState().scene).toBe(before);
    await user.click(screen.getByRole("button", { name: /Dismiss: File, person 1/ }));
    expect(screen.queryByText(/not a multiple of 3/)).not.toBeInTheDocument();
  });

  test("opens a project file with its reference image and depth", async () => {
    const { user } = await renderApp();
    const p = standingPerson();
    p.body[0].z = 33;
    const text = serializeProject({
      name: "pose", canvas: { width: 600, height: 400 },
      people: [p],
      reference: { dataUrl: "data:image/png;base64,AAAA", x: 1, y: 2, scale: 1, opacity: 0.4, locked: true },
      camera3d: { yaw: 0.3, pitch: 0, distance: 700 },
    });
    await openFile(user, new File([text], "x.openpose-project.json", { type: "application/json" }));
    await screen.findByRole("button", { name: "Person 1" });
    const s = useEditor.getState();
    expect(s.scene.canvas).toEqual({ width: 600, height: 400 });
    expect(s.scene.people[0].body[0].z).toBe(33);
    expect(s.camera3d.distance).toBe(700);
    expect(screen.getByRole("checkbox", { name: "Locked" })).toBeChecked();
  });

  test("rejects other file types", async () => {
    await renderApp();
    const input = screen.getByLabelText("Open a pose JSON, project file or reference image");
    fireEvent.change(input, { target: { files: [new File(["x"], "notes.txt", { type: "text/plain" })] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("notes.txt: only JSON files and images can be opened.");
  });

  test("restores every saved tab on start", async () => {
    const project = (name: string, person: string) => ({
      name,
      canvas: { width: 300, height: 300 },
      people: [standingPerson({ name: person })],
      reference: null,
      camera3d: { yaw: 0, pitch: 0, distance: 1000 },
    });
    await saveWorkspace({ projects: [project("first", "A"), project("second", "Saved")], active: 1 });
    await renderApp();
    expect(await screen.findByRole("button", { name: "Saved" })).toBeInTheDocument();
    const tabs = within(screen.getByRole("navigation", { name: "Open poses" }));
    expect(tabs.getByRole("button", { name: "second" })).toHaveAttribute("aria-current", "true");
    expect(tabs.getByRole("button", { name: "first" })).not.toHaveAttribute("aria-current");
    expect(useEditor.getState().past).toEqual([]);
  });

  test("drops files onto the page", async () => {
    const { container } = await renderApp();
    const app = container.querySelector(".app")!;
    const dataTransfer = { types: ["Files"], files: [poseFile(onePose)] };
    fireEvent.dragOver(app, { dataTransfer });
    expect(screen.getByText(/Drop a pose JSON/)).toBeInTheDocument();
    fireEvent.drop(app, { dataTransfer });
    expect(await screen.findByRole("button", { name: "Person 1" })).toBeInTheDocument();
    expect(screen.queryByText(/Drop a pose JSON/)).not.toBeInTheDocument();
  });

  test("keyboard undo and redo, but not inside text fields", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose));
    await screen.findByRole("button", { name: "Person 1" });
    await user.keyboard("{Control>}z{/Control}");
    expect(useEditor.getState().scene.people).toHaveLength(0);
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(useEditor.getState().scene.people).toHaveLength(1);
    await user.keyboard("{Control>}z{/Control}");
    await user.keyboard("{Control>}y{/Control}");
    expect(useEditor.getState().scene.people).toHaveLength(1);
    // Undo dropped the selection; pick the person again to reach the name field.
    await user.click(screen.getByRole("button", { name: "Person 1" }));
    await user.click(screen.getByRole("textbox", { name: "Name" }));
    await user.keyboard("{Control>}z{/Control}");
    expect(useEditor.getState().scene.people).toHaveLength(1);
  });

  test("new scene opens a tab; each tab keeps its pose, name and undo; all are autosaved", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose, "dancer.json"));
    await screen.findByRole("button", { name: "Person 1" });
    await user.click(screen.getByRole("button", { name: "New scene" }));
    const tabs = within(screen.getByRole("navigation", { name: "Open poses" }));
    expect(useEditor.getState().scene.people).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    await user.type(screen.getByRole("textbox", { name: "Pose name" }), "-two");
    expect(tabs.getByRole("button", { name: "pose-two" })).toHaveAttribute("aria-current", "true");
    await expectNoA11yViolations();

    await user.click(tabs.getByRole("button", { name: "dancer" }));
    expect(screen.getByRole("button", { name: "Person 1" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Pose name" })).toHaveValue("dancer");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(useEditor.getState().scene.people).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Redo" }));

    await waitFor(async () => expect((await loadWorkspace())?.projects.map((p) => p.name)).toEqual(["dancer", "pose-two"]));

    // An empty tab closes at once; one with a pose asks first.
    await user.click(tabs.getByRole("button", { name: "Close pose-two" }));
    expect(tabs.queryByRole("button", { name: "pose-two" })).not.toBeInTheDocument();
    await user.click(tabs.getByRole("button", { name: "Close dancer" }));
    await user.click(within(screen.getByRole("dialog", { name: "Close tab" })).getByRole("button", { name: "Cancel" }));
    expect(useEditor.getState().scene.people).toHaveLength(1);
    await user.click(tabs.getByRole("button", { name: "Close dancer" }));
    await user.click(screen.getByRole("button", { name: "Close tab" }));
    expect(useEditor.getState().scene.people).toHaveLength(0);
    expect(tabs.getByRole("button", { name: "pose" })).toHaveAttribute("aria-current", "true");
    await user.click(tabs.getByRole("button", { name: "New tab" }));
    expect(tabs.getAllByRole("button", { name: /^Close/ })).toHaveLength(2);
  });

  test("a file can open in a new tab", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose, "first.json"));
    await screen.findByRole("button", { name: "Person 1" });
    await openFile(user, poseFile(onePose, "second.json"));
    await user.click(await screen.findByRole("button", { name: "Open in new tab" }));
    const tabs = within(screen.getByRole("navigation", { name: "Open poses" }));
    expect(tabs.getByRole("button", { name: "second" })).toHaveAttribute("aria-current", "true");
    expect(useEditor.getState().scene.people).toHaveLength(1);
    expect(useEditor.getState().selection?.personId).toBe(useEditor.getState().scene.people[0].id);
    expect(useEditor.getState().past).toEqual([]);
  });

  test("the camera panel previews a view on the canvas and re-renders the pose", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose));
    await screen.findByRole("button", { name: "Person 1" });
    const rerender = screen.getByRole("button", { name: "Re-render from this camera" });
    expect(rerender).toBeDisabled();
    const before = useEditor.getState().scene.people[0].body.map((k) => k.x);
    fireEvent.change(screen.getByRole("slider", { name: "Turn around" }), { target: { value: "180" } });
    expect(screen.getByText("180°")).toBeInTheDocument();
    expect(useEditor.getState().scene.people[0].body.map((k) => k.x)).toEqual(before);
    await user.click(rerender);
    expect(useEditor.getState().camera3d.yaw).toBe(0);
    expect(useEditor.getState().scene.people[0].body.map((k) => k.x)).not.toEqual(before);
    expect(screen.getByText("Front camera: the pose as it is. Turn the camera to see it from elsewhere.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(useEditor.getState().scene.people[0].body.map((k) => k.x)).toEqual(before);
    await user.click(screen.getByRole("button", { name: "Guess depth" }));
    expect(useEditor.getState().notices.at(-1)?.text).toMatch(/^Depth guessed for 1 person\./);
    fireEvent.change(screen.getByRole("slider", { name: "Height" }), { target: { value: "30" } });
    await user.click(screen.getByRole("button", { name: "Back to front" }));
    expect(useEditor.getState().camera3d).toMatchObject({ yaw: 0, pitch: 0 });
    await expectNoA11yViolations();
  });

  test("the 3D preview can be collapsed", async () => {
    const { user } = await renderApp();
    const toggle = screen.getByRole("button", { name: "Collapse" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Expand" })).toHaveAttribute("aria-expanded", "false");
  });

  test("opening a file names the pose after it", async () => {
    const { user } = await renderApp();
    await openFile(user, poseFile(onePose, "dancer.json"));
    await screen.findByRole("button", { name: "Person 1" });
    expect(screen.getByRole("textbox", { name: "Pose name" })).toHaveValue("dancer");
    await openFile(user, poseFile(onePose, "other.json"));
    await user.click(await screen.findByRole("button", { name: "Add to scene" }));
    expect(screen.getByRole("textbox", { name: "Pose name" })).toHaveValue("dancer");
  });

  test("side panels collapse to their border and leave the tab order", async () => {
    localStorage.clear();
    const { user } = await renderApp();
    const scene = screen.getByRole("separator", { name: "Resize the scene panel" });
    scene.focus();
    await user.keyboard("{Home}");
    // Hidden content has no accessible name, so find the collapsed panel by id.
    expect(document.getElementById("scene-panel")).toHaveAttribute("inert");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("complementary", { name: "Scene" })).not.toHaveAttribute("inert");
    await expectNoA11yViolations();
  });
});
