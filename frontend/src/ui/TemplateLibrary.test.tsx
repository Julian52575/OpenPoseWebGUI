import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEditor } from "../editor/store";
import { expectNoA11yViolations } from "../test/axe";
import { resetStores } from "../test/resetStore";
import CreditsDialog from "./CreditsDialog";
import TemplateLibrary from "./TemplateLibrary";

beforeEach(resetStores);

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
