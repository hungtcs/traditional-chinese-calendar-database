import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS } from "../paths.js";

export const verifyCommand = defineCommand({
  meta: {
    name: "verify",
    description: "Verify consistency across raw, intermediate JSON, and binary data",
  },
  args: {
    raw: {
      type: "string",
      description: "Directory containing raw .txt files",
      default: DEFAULT_PATHS.rawDir,
    },
    intermediate: {
      type: "string",
      description: "Directory containing intermediate JSON files",
      default: DEFAULT_PATHS.intermediateDir,
    },
    binary: {
      type: "string",
      description: "Path to the compact binary file",
      default: DEFAULT_PATHS.binaryFile,
    },
  },
  async run({ args }) {
    console.log(`[verify] raw:          ${path.resolve(args.raw)}`);
    console.log(`[verify] intermediate: ${path.resolve(args.intermediate)}`);
    console.log(`[verify] binary:       ${path.resolve(args.binary)}`);
    console.log("[verify] Not yet implemented.");
  },
});
