/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => ({
  // GitHub Pages serves the app under /OpenPoseWebGUI/; VITE_BASE overrides it (the Docker image uses /).
  base: command === "build" || isPreview ? (loadEnv(mode, ".", "VITE_").VITE_BASE || "/OpenPoseWebGUI/") : "/",
  plugins: [react()],
  server: {
    // 0.0.0.0 so the dev container's published port reaches it.
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.ts",
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      thresholds: {
        "src/{model,io,render,editor,persistence}/**": { lines: 90 },
      },
    },
  },
}));
