import path from "node:path";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { defineConfig } from "vite";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

export default defineConfig({
  base: "./",
  devtools: {
    apply: "serve",
  },
  plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  resolve: {
    alias: {
      "@data": path.join(REPO_ROOT, "data"),
    },
  },
  server: {
    fs: {
      allow: [REPO_ROOT],
    },
  },
});
