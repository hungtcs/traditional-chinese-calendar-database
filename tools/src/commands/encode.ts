import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS, REPO_ROOT } from "../paths.js";
import {
  ReferenceBinaryReader,
  TCCD_DEFAULT_METADATA,
  encodeBinary,
  readIntermediateDataset,
  writeBinaryFile,
} from "../encoder/index.js";
import { emitAllSdkDataFiles, formatCHeader } from "./sdk-embed.js";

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
    metadata: {
      type: "string",
      description:
        "UTF-8 author/metadata signature embedded before CRC-32 (pass empty string to omit)",
      default: TCCD_DEFAULT_METADATA,
    },
    embedSdks: {
      type: "boolean",
      description:
        "Also sync embedded calendar data files across all 9 language SDKs",
      default: true,
    },
    cHeader: {
      type: "string",
      description:
        "Optional path to also emit an embedded C header (e.g. sdks/c/src/tccd_data.h)",
    },
  },
  async run({ args }) {
    const start = performance.now();
    const inputDir = path.resolve(args.input);
    const outputFile = path.resolve(args.output);

    const dataset = await readIntermediateDataset(inputDir);
    const binary = encodeBinary(dataset, {
      metadata: args.metadata,
    });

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
    const embedMeta = {
      startYear: reader.header.startYear,
      endYear: reader.header.endYear,
      crcHex,
      metadata: reader.header.metadata,
    };

    if (args.embedSdks) {
      const written = await emitAllSdkDataFiles(
        REPO_ROOT,
        binary,
        embedMeta,
      );
      console.log(`  embedded SDKs (${written.length}): ${written.join(", ")}`);
    }

    if (args.cHeader) {
      const headerPath = path.resolve(args.cHeader);
      await mkdir(path.dirname(headerPath), { recursive: true });
      await writeFile(headerPath, formatCHeader(binary, embedMeta), "utf8");
      console.log(`  c-header: ${headerPath}`);
    }

    console.log(
      `Encoded ${reader.header.startYear}-${reader.header.endYear} ` +
        `(${dataset.days.length} days) -> ${binary.length} bytes ` +
        `(CRC-32 ${crcHex}${reader.header.metadata ? `, metadata ${new TextEncoder().encode(reader.header.metadata).length}B` : ""}) in ${elapsedMs}ms`,
    );
    console.log(`  output: ${outputFile}`);
  },
});
