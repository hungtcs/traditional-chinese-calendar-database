import path from "node:path";

export const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

export const DEFAULT_PATHS = {
  rawDir: path.join(REPO_ROOT, "data/raw"),
  intermediateDir: path.join(REPO_ROOT, "data/intermediate"),
  distDir: path.join(REPO_ROOT, "data/dist"),
  binaryFile: path.join(REPO_ROOT, "data/dist/calendar.bin"),
} as const;
