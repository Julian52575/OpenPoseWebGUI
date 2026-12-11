# Orbiting the 3D view makes the camera sliders flicker

## Symptom

After dragging in the 3D view, the *Turn around* and *Height* values kept
jumping between nearby angles for a while before settling.

## Cause

The camera has two sources: OrbitControls (dragging the 3D view) and the
store (sliders, re-render, tab switch). The 3D view reported every orbit
step to the store, and an effect moved the 3D camera whenever the store's
camera differed from it. OrbitControls reports many steps per frame, and
React renders them later, so the effect saw an older step, moved the
camera back to it, which reported again: the two sides chased each other.

## Fix

`preview3d/cameraLink.ts` remembers (in a WeakSet) every camera state the
orbit reported. Those never move the 3D camera, however late they render;
only states made elsewhere do. Restoring a tab copies its camera, so a
state that once came from orbiting still moves the view on a tab switch.

## Check

`preview3d/cameraLink.test.ts` and the tab test in `editor/store.test.ts`.
The headless browsers here have no WebGL, so the drag itself is only
checked by hand.
