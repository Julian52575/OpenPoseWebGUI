import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEditor } from "../editor/store";
import { expectNoA11yViolations } from "../test/axe";
import { standingPerson } from "../test/fixtures";
import { resetStores } from "../test/resetStore";
import Notices from "./Notices";
import Toolbar from "./Toolbar";
import { fileBase, nameFromFile } from "./actions";

function setup() {
  resetStores();
  useEditor.getState().addPeople([standingPerson()]);
  const user = userEvent.setup();
  const downloads: { name: string; blob: Blob }[] = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
    downloads.push({ name: "", blob: b as Blob });
    return "blob:x";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads[downloads.length - 1].name = this.download;
  });
  render(
    <>
      <Toolbar onOpenTemplates={() => undefined} onOpenCredits={() => undefined} />
      <main>
        <Notices />
      </main>
    </>,
  );
  return { user, downloads };
}

afterEach(() => vi.restoreAllMocks());

describe("Toolbar", () => {
  test("is accessible", async () => {
    setup();
    await expectNoA11yViolations();
  });

  test("downloads the OpenPose JSON and the project file", async () => {
    const { user, downloads } = setup();
    await user.click(screen.getByRole("button", { name: "JSON" }));
    expect(downloads[0].name).toBe("pose.json");
    const json = JSON.parse(await downloads[0].blob.text());
    expect(json.canvas_width).toBe(512);
    expect(json.people[0].pose_keypoints_2d).toHaveLength(54);

    await user.click(screen.getByRole("button", { name: "Save project" }));
    expect(downloads[1].name).toBe("pose.openpose-project.json");
    expect(JSON.parse(await downloads[1].blob.text()).format).toBe("openpose-web-project");
  });

  test("reports a PNG export failure", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "PNG" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/PNG export failed/);
  });

  test("copies the JSON to the clipboard", async () => {
    const { user } = setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Copy JSON" }));
    expect(JSON.parse(writeText.mock.calls[0][0]).people).toHaveLength(1);
    expect(await screen.findByText("JSON copied to the clipboard.")).toBeInTheDocument();
  });

  test("copying a PNG without ClipboardItem support says so", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Copy PNG" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot copy images/);
  });

  test("undo/redo buttons follow history; labels toggle", async () => {
    const { user } = setup();
    const undo = screen.getByRole("button", { name: "Undo" });
    const redo = screen.getByRole("button", { name: "Redo" });
    expect(redo).toBeDisabled();
    await user.click(undo);
    expect(useEditor.getState().scene.people).toHaveLength(0);
    expect(undo).toBeDisabled();
    await user.click(redo);
    expect(useEditor.getState().scene.people).toHaveLength(1);
    await user.click(screen.getByRole("checkbox", { name: "Labels" }));
    expect(useEditor.getState().showLabels).toBe(true);
  });

  test("canvas size: presets and custom values", async () => {
    const { user } = setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Canvas size preset" }), "832 × 1216");
    expect(useEditor.getState().scene.canvas).toEqual({ width: 832, height: 1216 });
    const width = screen.getByRole("spinbutton", { name: "Canvas width" });
    await user.clear(width);
    await user.type(width, "640{Enter}");
    expect(useEditor.getState().scene.canvas).toEqual({ width: 640, height: 1216 });
    expect(screen.getByRole("combobox", { name: "Canvas size preset" })).toHaveValue("custom");
    await user.clear(width);
    await user.type(width, "0");
    await user.tab();
    expect(width).toHaveValue(640);
    await user.selectOptions(screen.getByRole("combobox", { name: "Canvas size preset" }), "Custom");
    expect(useEditor.getState().scene.canvas.width).toBe(640);
  });

  test("the pose name names every export and is one undo step", async () => {
    const { user, downloads } = setup();
    const name = screen.getByRole("textbox", { name: "Pose name" });
    expect(name).toHaveValue("pose");
    await user.clear(name);
    await user.type(name, "hero: v2");
    expect(useEditor.getState().scene.name).toBe("hero: v2");
    await user.click(screen.getByRole("button", { name: "JSON" }));
    await user.click(screen.getByRole("button", { name: "Save project" }));
    expect(downloads.map((d) => d.name)).toEqual(["hero- v2.json", "hero- v2.openpose-project.json"]);
    expect(JSON.parse(await downloads[1].blob.text()).name).toBe("hero: v2");
    // The JSON itself has no name: ControlNet would not expect one.
    expect(JSON.parse(await downloads[0].blob.text())).not.toHaveProperty("name");
    useEditor.getState().undo();
    expect(useEditor.getState().scene.name).toBe("pose");
  });
});

describe("file names", () => {
  test("are safe on every system and fall back to pose", () => {
    expect(fileBase('a/b\\c:d*e?f"g<h>i|j\u0001k')).toBe("a-b-c-d-e-f-g-h-i-j-k");
    expect(fileBase("  ..hidden ")).toBe("hidden");
    expect(fileBase("   ")).toBe("pose");
  });

  test("come from opened files", () => {
    expect(nameFromFile("hero.json")).toBe("hero");
    expect(nameFromFile("hero.openpose-project.json")).toBe("hero");
    expect(nameFromFile("HERO.JSON")).toBe("HERO");
    expect(nameFromFile(".json")).toBe("pose");
  });
});
