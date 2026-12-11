import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expectNoA11yViolations } from "../test/axe";
import Splitter from "./Splitter";
import { usePanelWidth } from "./usePanelWidth";

function Harness({ side, start = 200 }: { side: "left" | "right"; start?: number }) {
  const [w, setW] = useState(start);
  return (
    <main>
      <div id="panel" style={{ width: w }}>
        panel
      </div>
      <Splitter label="Resize the panel" value={w} max={240} onChange={setW} side={side} controls="panel" />
    </main>
  );
}

const sep = () => screen.getByRole("separator", { name: "Resize the panel" });

describe("Splitter", () => {
  test("is an accessible window splitter", async () => {
    render(<Harness side="left" />);
    expect(sep()).toHaveAttribute("aria-valuenow", "200");
    expect(sep()).toHaveAttribute("aria-valuemin", "0");
    expect(sep()).toHaveAttribute("aria-valuemax", "240");
    expect(sep()).toHaveAttribute("aria-orientation", "vertical");
    await expectNoA11yViolations();
  });

  test("keyboard: arrows move the border, Home/End go to the limits, Enter collapses and restores", async () => {
    const user = userEvent.setup();
    render(<Harness side="left" />);
    sep().focus();
    await user.keyboard("{ArrowLeft}");
    expect(sep()).toHaveAttribute("aria-valuenow", "184");
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(sep()).toHaveAttribute("aria-valuenow", "240");
    await user.keyboard("{Enter}");
    expect(sep()).toHaveAttribute("aria-valuenow", "0");
    await user.keyboard("{ArrowLeft}");
    expect(sep()).toHaveAttribute("aria-valuenow", "0");
    await user.keyboard("{Enter}");
    expect(sep()).toHaveAttribute("aria-valuenow", "240");
    await user.keyboard("{Home}");
    expect(sep()).toHaveAttribute("aria-valuenow", "0");
    await user.keyboard("{End}");
    expect(sep()).toHaveAttribute("aria-valuenow", "240");
    await user.keyboard("x");
    expect(sep()).toHaveAttribute("aria-valuenow", "240");
  });

  test("on the right side, moving the border left widens the panel", async () => {
    const user = userEvent.setup();
    render(<Harness side="right" start={100} />);
    sep().focus();
    await user.keyboard("{ArrowLeft}");
    expect(sep()).toHaveAttribute("aria-valuenow", "116");
  });

  test("dragging resizes within 0..max; double-click collapses and restores", () => {
    render(<Harness side="left" />);
    fireEvent.pointerDown(sep(), { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(sep(), { clientX: 70, pointerId: 1 });
    expect(sep()).toHaveAttribute("aria-valuenow", "170");
    fireEvent.pointerMove(sep(), { clientX: 400, pointerId: 1 });
    expect(sep()).toHaveAttribute("aria-valuenow", "240");
    fireEvent.pointerMove(sep(), { clientX: -400, pointerId: 1 });
    expect(sep()).toHaveAttribute("aria-valuenow", "0");
    fireEvent.pointerUp(sep(), { pointerId: 1 });
    fireEvent.pointerMove(sep(), { clientX: 300, pointerId: 1 });
    expect(sep()).toHaveAttribute("aria-valuenow", "0");
    fireEvent.doubleClick(sep());
    expect(sep()).toHaveAttribute("aria-valuenow", "240");
    fireEvent.doubleClick(sep());
    expect(sep()).toHaveAttribute("aria-valuenow", "0");
  });
});

describe("usePanelWidth", () => {
  function Probe() {
    const [w, set, max] = usePanelWidth("left", 10);
    return (
      <button type="button" onClick={() => set(w - 50)}>
        {w}/{max}
      </button>
    );
  }

  beforeEach(() => localStorage.clear());

  test("starts at the maximum, remembers changes, and clamps saved values", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Probe />);
    // jsdom has no stylesheet: 16 px per rem.
    await user.click(screen.getByRole("button", { name: "160/160" }));
    unmount();
    render(<Probe />);
    expect(screen.getByRole("button", { name: "110/160" })).toBeInTheDocument();
    localStorage.setItem("openpose-web:panel-width:left", "9999");
    render(<Probe />);
    expect(screen.getAllByRole("button").at(-1)).toHaveTextContent("160/160");
  });
});
