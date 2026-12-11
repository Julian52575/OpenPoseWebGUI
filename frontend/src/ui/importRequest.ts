import { create } from "zustand";
import type { Imported } from "../io/importText";

/** An import waiting for the user to choose "replace" or "add". */
export const usePendingImport = create<{ pending: Imported | null }>(() => ({ pending: null }));

export const requestImport = (imported: Imported) => usePendingImport.setState({ pending: imported });
export const clearPendingImport = () => usePendingImport.setState({ pending: null });
