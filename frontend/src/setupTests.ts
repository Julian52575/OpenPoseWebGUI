import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";

// jsdom has no 2D canvas; returning null (as browsers do for unknown contexts) keeps it quiet.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
