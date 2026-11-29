import { defineConfig } from "vitest/config";

export default defineConfig({
  // Preact's automatic JSX runtime, compiled by esbuild: no plugin needed.
  esbuild: {
    jsx: "automatic",
    jsxImportSource: "preact",
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  test: {
    environment: "happy-dom",
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
