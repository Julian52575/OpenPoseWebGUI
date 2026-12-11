import { create } from "zustand";
import { keepOnHotUpdate } from "./hmr";

type Counter = { count: number; name: string; inc: () => void };
const makeStore = (step: number) =>
  create<Counter>()((set, get) => ({ count: 0, name: "new", inc: () => set({ count: get().count + step }) }));

describe("keepOnHotUpdate", () => {
  test("a re-run module's store keeps the previous data but uses the new actions", () => {
    const hot = { data: {} as Record<string, unknown> };
    const first = makeStore(1);
    keepOnHotUpdate(hot, "counter", first);
    first.setState({ count: 5, name: "kept" });

    // Vite runs the module again: a new store, with edited code.
    const second = makeStore(10);
    keepOnHotUpdate(hot, "counter", second);
    expect(second.getState()).toMatchObject({ count: 5, name: "kept" });
    second.getState().inc();
    expect(second.getState().count).toBe(15);

    // And again, from the second one.
    const third = makeStore(1);
    keepOnHotUpdate(hot, "counter", third);
    expect(third.getState().count).toBe(15);
  });

  test("does nothing outside the dev server", () => {
    const store = makeStore(1);
    keepOnHotUpdate(undefined, "counter", store);
    expect(store.getState().count).toBe(0);
  });
});
