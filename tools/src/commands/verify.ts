import { readFile } from "node:fs/promises";
import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS } from "../paths.js";
import { parseRawDirectory } from "../parser/index.js";
import {
  ReferenceBinaryReader,
  readIntermediateDataset,
} from "../encoder/index.js";
import type { CalendarDayRecord } from "../schema/index.js";

function assertDaysEqual(
  left: CalendarDayRecord[],
  right: CalendarDayRecord[],
  label: string,
): void {
  if (left.length !== right.length) {
    throw new Error(
      `[${label}] Day count mismatch: ${left.length} !== ${right.length}`,
    );
  }
  for (let i = 0; i < left.length; i++) {
    const a = left[i]!;
    const b = right[i]!;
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
        `[${label}] Mismatch at index ${i} (${a.date}): ${JSON.stringify(a)} !== ${JSON.stringify(b)}`,
      );
    }
  }
}

export const verifyCommand = defineCommand({
  meta: {
    name: "verify",
    description:
      "Verify 100% day-by-day consistency across raw, intermediate JSON, and binary data",
  },
  args: {
    raw: {
      type: "string",
      description: "Directory containing raw .txt files",
      default: DEFAULT_PATHS.rawDir,
    },
    intermediate: {
      type: "string",
      description: "Directory containing intermediate JSON / NDJSON files",
      default: DEFAULT_PATHS.intermediateDir,
    },
    binary: {
      type: "string",
      description: "Path to the compact binary file",
      default: DEFAULT_PATHS.binaryFile,
    },
  },
  async run({ args }) {
    const start = performance.now();
    const rawDir = path.resolve(args.raw);
    const intermediateDir = path.resolve(args.intermediate);
    const binaryFile = path.resolve(args.binary);

    const [rawDataset, intermediateDataset, binaryBytes] = await Promise.all([
      parseRawDirectory(rawDir),
      readIntermediateDataset(intermediateDir),
      readFile(binaryFile),
    ]);

    assertDaysEqual(
      rawDataset.days,
      intermediateDataset.days,
      "raw vs intermediate",
    );

    const reader = new ReferenceBinaryReader(
      new Uint8Array(
        binaryBytes.buffer,
        binaryBytes.byteOffset,
        binaryBytes.byteLength,
      ),
    );
    const decodedDays = reader.expandAllDays();
    assertDaysEqual(
      intermediateDataset.days,
      decodedDays,
      "intermediate vs binary",
    );

    const elapsedMs = (performance.now() - start).toFixed(1);
    const crcHex = `0x${reader.header.crc32.toString(16).padStart(8, "0")}`;
    console.log(
      `Verified ${decodedDays.length} days (${reader.header.startYear}-${reader.header.endYear}) across raw == intermediate == binary (${binaryBytes.length} bytes, CRC-32 ${crcHex}) in ${elapsedMs}ms`,
    );
  },
});
