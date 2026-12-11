import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEditor } from "../editor/store";
import { expectNoA11yViolations } from "../test/axe";
import { resetStores } from "../test/resetStore";
import { imageSizes } from "./actions";
import ReferencePanel from "./ReferencePanel";

const png = () => new File([new Uint8Array([137, 80, 78, 71])], "ref.png", { type: "image/png" });

beforeEach(resetStores);

describe("ReferencePanel", () => {
  test("loads, adjusts, locks, fits and removes the reference image", async () => {
    const user = userEvent.setup();
    render(<main><ReferencePanel /></main>);
    await expectNoA11yViolations();
    await user.upload(screen.getByLabelText("Reference image file"), png());
    await waitFor(() => expect(useEditor.getState().scene.reference).not.toBeNull());
    const ref = useEditor.getState().scene.reference!;
    expect(ref.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(ref).toMatchObject({ x: 0, y: 0, scale: 1, opacity: 0.5, locked: false });
    await expectNoA11yViolations();

    const x = screen.getByRole("spinbutton", { name: "x" });
    await user.clear(x);
    await user.type(x, "12");
    expect(useEditor.getState().scene.reference!.x).toBe(12);

    await user.click(screen.getByRole("checkbox", { name: "Locked" }));
    expect(useEditor.getState().scene.reference!.locked).toBe(true);
    expect(x).toBeDisabled();
    expect(screen.getByRole("slider", { name: /Opacity/ })).toBeEnabled();

    imageSizes.set(ref.dataUrl, { width: 640, height: 480 });
    await user.click(screen.getByRole("button", { name: "Fit canvas to image" }));
    await waitFor(() => expect(useEditor.getState().scene.canvas).toEqual({ width: 640, height: 480 }));
    expect(useEditor.getState().scene.reference).toMatchObject({ x: 0, y: 0, scale: 1 });

    await user.click(screen.getByRole("button", { name: "Remove image" }));
    expect(useEditor.getState().scene.reference).toBeNull();
  });

  test("refuses a file that is not an image", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<main><ReferencePanel /></main>);
    await user.upload(screen.getByLabelText("Reference image file"), new File(["hi"], "a.txt", { type: "text/plain" }));
    await waitFor(() => expect(useEditor.getState().notices[0]?.text).toBe("That file is not an image."));
    expect(useEditor.getState().scene.reference).toBeNull();
  });
});
