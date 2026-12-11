import { render, screen } from "@testing-library/react";
import type { HTMLAttributes } from "react";
import { expectNoA11yViolations } from "../test/axe";
import Preview3D from "./Preview3D";

// jsdom has no WebGL: keep only the wrapper div the real Canvas renders, with its HTML attributes.
vi.mock("@react-three/fiber", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@react-three/fiber")>()),
  Canvas: ({ children: _children, camera: _camera, onPointerMissed: _missed, ...div }: HTMLAttributes<HTMLDivElement> & Record<string, unknown>) => (
    <div {...div} />
  ),
}));

describe("3D preview", () => {
  test("is named for assistive technology without breaking ARIA rules", async () => {
    render(
      <main>
        <Preview3D />
      </main>,
    );
    expect(screen.getByRole("img", { name: /^3D preview, camera yaw -?\d+°$/ })).toBeInTheDocument();
    await expectNoA11yViolations();
  });
});
