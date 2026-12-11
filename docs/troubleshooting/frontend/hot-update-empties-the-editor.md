# A hot update empties the editor

## Symptom

On the dev server (`just up` or `npm run dev`), saving a source file made
the open poses disappear: the canvas and the people list were empty until
the page was reloaded by hand.

## Cause

Vite re-runs a changed module and every module that imports it, up to the
React components. The editor's zustand store is created at module level in
`editor/store.ts`, which imports most of `model/` and `editor/`. Re-running
it made a new, empty store, and the components switched to it. The saved
tabs are only read from IndexedDB when the app starts, so nothing filled
the new store again.

## Fix

`editor/hmr.ts` has `keepOnHotUpdate(import.meta.hot, key, store)`. It
keeps each store in `import.meta.hot.data`, and on the next run copies the
previous store's data (not its actions, which may have changed) into the
new one. The editor, user-folder and pending-import stores use it. Tab ids
gained a random part and notice ids continue from the carried-over ones,
since the module's counters restart at zero.

In production `import.meta.hot` is undefined and the helper does nothing.

## Check

`editor/hmr.test.ts` covers the helper. To see it on a dev server: open a
pose, add a blank line to `src/model/geometry.ts`, and the pose stays.
