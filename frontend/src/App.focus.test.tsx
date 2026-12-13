import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import App from "./App";
import { useEditor } from "./editor/store";
import { expectNoA11yViolations } from "./test/axe";
import { standingPerson } from "./test/fixtures";
import { resetStores } from "./test/resetStore";

// jsdom has no WebGL: pretend it has, with a stand-in for the 3D view.
vi.mock("./preview3d/webgl", () => ({ hasWebGL: () => true }));
vi.mock("./preview3d/Preview3D", () => ({ default: () => <div role="img" aria-label="3D preview" /> }));

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetStores();
});

describe("view focus", () => {
  test("swaps the 2D canvas and the 3D view between the middle and the side panel", async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "People" })).toBeInTheDocument());
    await act(() => new Promise((r) => setTimeout(r, 0)));
    const swap = screen.getByRole("button", { name: "3D in the middle" });
    expect(swap).toHaveAttribute("aria-pressed", "false");
    expect(await screen.findByRole("img", { name: "3D preview" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "3D view" })).not.toBeInTheDocument();

    await user.click(swap);
    expect(swap).toHaveAttribute("aria-pressed", "true");
    const middle = screen.getByRole("region", { name: "3D view" });
    expect(middle).toContainElement(await screen.findByRole("img", { name: "3D preview" }));
    expect(screen.getByRole("heading", { name: "2D canvas" })).toBeInTheDocument();
    // The canvas, now in the side panel, still edits.
    expect(screen.getByRole("application", { name: /Pose editor canvas/ })).toBeInTheDocument();
    await expectNoA11yViolations();

    act(() => useEditor.getState().addPeople([standingPerson()]));
    await user.click(screen.getByRole("button", { name: "All depth to 0" }));
    await user.click(swap);
    expect(screen.queryByRole("region", { name: "3D view" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "3D preview" })).toBeInTheDocument();
  });
});
