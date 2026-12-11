import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEditor } from "../editor/store";
import { expectNoA11yViolations } from "../test/axe";
import { IDBFactory } from "fake-indexeddb";
import { flat, STANDING } from "../test/fixtures";
import { resetStores } from "../test/resetStore";
import { useUserFolders } from "../templates/userFolders";
import CreditsDialog from "./CreditsDialog";
import TemplateLibrary from "./TemplateLibrary";

beforeEach(() => {
  resetStores();
  globalThis.indexedDB = new IDBFactory();
  useUserFolders.setState({ folders: [], loaded: false });
});

function folderFile(path: string, text: string) {
  const f = new File([text], path.split("/").at(-1)!, { type: "application/json" });
  Object.defineProperty(f, "webkitRelativePath", { value: path });
  return f;
}

describe("TemplateLibrary", () => {
  test("lists, filters and adds templates, showing each author", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TemplateLibrary onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Pose templates" });
    const grid = await within(dialog).findByRole("list");
    expect(within(grid).getAllByRole("button").length).toBeGreaterThan(150);
    expect(within(dialog).getAllByText(/by ChrGriffin/).length).toBeGreaterThan(0);

    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Category" }), "waving");
    expect(within(dialog).getByText("1 pose")).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Category" }), "All categories");
    await user.type(within(dialog).getByRole("searchbox", { name: "Search" }), "t-pose");
    expect(within(dialog).getByText("2 poses")).toBeInTheDocument();
    await expectNoA11yViolations();

    await user.click(within(dialog).getByRole("button", { name: /^T-pose 1, ?T-pose · by ChrGriffin$/ }));
    expect(useEditor.getState().scene.people).toHaveLength(1);
    expect(useEditor.getState().selection?.personId).toBe(useEditor.getState().scene.people[0].id);
    expect(onClose).toHaveBeenCalled();
  });

  test("two-person templates add both people", async () => {
    const user = userEvent.setup();
    render(<TemplateLibrary onClose={() => undefined} />);
    await user.type(await screen.findByRole("searchbox", { name: "Search" }), "two people");
    await user.click(screen.getByRole("button", { name: /^standing, front view, two people,/ }));
    expect(useEditor.getState().scene.people.map((p) => p.name)).toEqual(["Person 1", "Person 2"]);
  });

  test("closes on Escape", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TemplateLibrary onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});

describe("TemplateLibrary folders", () => {
  test("adds a folder from the computer, browses it, and removes it", async () => {
    const user = userEvent.setup();
    render(
      <main>
        <TemplateLibrary onClose={() => undefined} />
      </main>,
    );
    const dialog = screen.getByRole("dialog", { name: "Pose templates" });
    await within(dialog).findByRole("list");
    const pose = JSON.stringify({ people: [{ pose_keypoints_2d: flat(STANDING) }] });
    await user.upload(within(dialog).getByLabelText("Folder of pose JSON files"), [
      folderFile("Poses/standing/hero.json", pose),
      folderFile("Poses/villain.json", pose),
      folderFile("Poses/bad.json", "{"),
    ]);
    // Reading files and IndexedDB can be slow when the whole suite runs in parallel.
    await within(dialog).findByText("2 poses", undefined, { timeout: 5000 });
    expect(within(dialog).getByRole("combobox", { name: "Source" })).toHaveValue(useUserFolders.getState().folders[0].id);
    expect(within(dialog).getByRole("button", { name: /^hero, ?standing · your folder Poses$/ })).toBeInTheDocument();
    expect(useEditor.getState().notices.map((n) => n.text)).toEqual([
      "Added “Poses”: 2 poses.",
      "1 file was not a pose and skipped: bad.json",
    ]);
    await expectNoA11yViolations();

    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Category" }), "standing");
    expect(within(dialog).getByText("1 pose")).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Source" }), "All sources");
    expect(within(dialog).getByText("44 poses")).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole("combobox", { name: "Source" }), "Folder: Poses");
    await user.click(within(dialog).getByRole("button", { name: "Remove folder" }));
    expect(useUserFolders.getState().folders).toEqual([]);
    expect(within(dialog).getByRole("combobox", { name: "Source" })).toHaveValue("built-in");
    // Renders the 177 built-in thumbnails several times: slow in jsdom under a parallel suite.
  }, 15_000);

  test("a folder with no poses is reported, not added", async () => {
    const user = userEvent.setup();
    render(<TemplateLibrary onClose={() => undefined} />);
    await screen.findByRole("list");
    await user.upload(screen.getByLabelText("Folder of pose JSON files"), [folderFile("Empty/x.json", "[]")]);
    await vi.waitFor(() => expect(useEditor.getState().notices[0]?.text).toBe("No OpenPose JSON found in “Empty”."));
    expect(screen.queryByRole("option", { name: /Folder:/ })).not.toBeInTheDocument();
  });
});

describe("CreditsDialog", () => {
  test("credits every collection with its licence", async () => {
    render(<CreditsDialog onClose={() => undefined} />);
    const dialog = screen.getByRole("dialog", { name: "About / Credits" });
    for (const name of ["ComfyUI-OpenPose-Studio", "OpenPoses Collection", "Rock's Simple OpenPose Editor"]) {
      expect(within(dialog).getByText(name)).toBeInTheDocument();
    }
    expect(within(dialog).getByText(/Copyright \(c\) 2026 andreszs/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Copyright \(c\) 2025 Rock Stevens/)).toBeInTheDocument();
    expect(within(dialog).getAllByText(/free to use for any and all projects/i).length).toBeGreaterThan(0);
    await expectNoA11yViolations();
  });
});
