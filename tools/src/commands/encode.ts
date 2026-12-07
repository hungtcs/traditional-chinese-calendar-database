import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS } from "../paths.js";
import {
  ReferenceBinaryReader,
  encodeBinary,
  readIntermediateDataset,
  writeBinaryFile,
} from "../encoder/index.js";

export const encodeCommand = defineCommand({
  meta: {
    name: "encode",
    description:
      "Encode intermediate JSON / NDJSON into a compact TCCD v1 binary database file",
  },
  args: {
    input: {
      type: "string",
      alias: "i",
      description: "Directory containing intermediate files",
      default: DEFAULT_PATHS.intermediateDir,
    },
    output: {
      type: "string",
      alias: "o",
      description: "Output path for the compact binary file",
      default: DEFAULT_PATHS.binaryFile,
    },
    verify: {
      type: "boolean",
      description: "Verify every day via round-trip decode before writing",
      default: true,
    },
  },
  async run({ args }) {
    const start = performance.now();
    const inputDir = path.resolve(args.input);
    const outputFile = path.resolve(args.output);

    const dataset = await readIntermediateDataset(inputDir);
    const binary = encodeBinary(dataset);

    const reader = new ReferenceBinaryReader(binary);
    if (args.verify) {
      const decoded = reader.expandAllDays();
      if (decoded.length !== dataset.days.length) {
        throw new Error(
          `Round-trip day count mismatch: decoded ${decoded.length}, expected ${dataset.days.length}`,
        );
      }
      for (let i = 0; i < decoded.length; i++) {
        const a = decoded[i]!;
        const b = dataset.days[i]!;
        if (
          a.date !== b.date ||
          a.weekday !== b.weekday ||
          a.solarTerm !== b.solarTerm ||
          a.lunar.year !== b.lunar.year ||
          a.lunar.month !== b.lunar.month ||
          a.lunar.day !== b.lunar.day ||
          a.lunar.isLeapMonth !== b.lunar.isLeapMonth
        ) {
          throw new Error(
            `Round-trip mismatch at ${b.date}: decoded=${JSON.stringify(a)}, expected=${JSON.stringify(b)}`,
          );
        }
      }
    }

    await writeBinaryFile(binary, outputFile);

    const elapsedMs = (performance.now() - start).toFixed(1);
    const crcHex = `0x${reader.header.crc32.toString(16).padStart(8, "0")}`;
    console.log(
      `Encoded ${reader.header.startYear}-${reader.header.endYear} ` +
        `(${dataset.days.length} days) -> ${binary.length} bytes ` +
        `(CRC-32 ${crcHex}) in ${elapsedMs}ms`,
    );
    console.log(`  output: ${outputFile}`);
  },
});
