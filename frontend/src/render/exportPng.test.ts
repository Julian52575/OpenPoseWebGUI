import { standingPerson } from "../test/fixtures";
import { renderSkeletonCanvas, skeletonPng } from "./exportPng";

const fakeCtx = () =>
  new Proxy({} as Record<string, unknown>, {
    get: (t, k) =>
      k in t
        ? t[k as string]
        : k === "createImageData"
          ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : () => undefined,
    set: (t, k, v) => ((t[k as string] = v), true),
  });

describe("PNG export", () => {
  afterEach(() => vi.restoreAllMocks());

  test("renders at canvas size", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(fakeCtx() as never);
    const c = renderSkeletonCanvas({ width: 512.4, height: 768 }, [standingPerson()]);
    expect([c.width, c.height]).toEqual([512, 768]);
  });

  test("fails clearly without a 2D context", () => {
    expect(() => renderSkeletonCanvas({ width: 1, height: 1 }, [])).toThrow(/cannot draw/);
  });

  test("resolves a PNG blob, or rejects when the browser gives none", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(fakeCtx() as never);
    const blob = new Blob(["x"], { type: "image/png" });
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(blob));
    await expect(skeletonPng({ width: 1, height: 1 }, [])).resolves.toBe(blob);
    expect(toBlob.mock.calls[0][1]).toBe("image/png");
    toBlob.mockImplementation((cb) => cb(null));
    await expect(skeletonPng({ width: 1, height: 1 }, [])).rejects.toThrow(/could not be created/);
  });
});
