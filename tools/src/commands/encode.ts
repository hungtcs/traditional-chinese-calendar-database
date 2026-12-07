import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS } from "../paths.js";

export const encodeCommand = defineCommand({
  meta: {
    name: "encode",
    description: "Encode intermediate JSON into a compact binary database file",
  },
  args: {
    input: {
      type: "string",
      alias: "i",
      description: "Directory containing intermediate JSON files",
      default: DEFAULT_PATHS.intermediateDir,
    },
    output: {
      type: "string",
      alias: "o",
      description: "Output path for the compact binary file",
      default: DEFAULT_PATHS.binaryFile,
    },
  },
  async run({ args }) {
    const inputDir = path.resolve(args.input);
    const outputFile = path.resolve(args.output);
    console.log(`[encode] input:  ${inputDir}`);
    console.log(`[encode] output: ${outputFile}`);
    console.log("[encode] Not yet implemented.");
  },
});
