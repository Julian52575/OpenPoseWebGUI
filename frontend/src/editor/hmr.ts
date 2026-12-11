import type { StoreApi } from "zustand";

/**
 * Vite re-runs a module on a hot update, so a store defined in it would
 * start again empty and the open poses would vanish until a reload. This
 * copies the previous store's data (not its actions, which may have
 * changed) into the new one. A no-op in production, where `hot` is undefined.
 */
export function keepOnHotUpdate<T extends object>(hot: { data: Record<string, unknown> } | undefined, key: string, store: StoreApi<T>) {
  if (!hot) return;
  const previous = hot.data[key] as StoreApi<T> | undefined;
  if (previous) {
    const data = Object.entries(previous.getState()).filter(([, v]) => typeof v !== "function");
    store.setState(Object.fromEntries(data) as Partial<T>);
  }
  hot.data[key] = store;
}
