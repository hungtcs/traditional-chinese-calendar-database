import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  CalendarDayRecord,
  CalendarManifest,
  LunarYearsFile,
} from "../schema/index.js";
import type { ParsedDataset } from "../parser/resolve-calendar.js";

export async function readIntermediateDataset(
  intermediateDir: string,
): Promise<ParsedDataset> {
  const manifestPath = path.join(intermediateDir, "manifest.json");
  const daysPath = path.join(intermediateDir, "days.ndjson");
  const lunarYearsPath = path.join(intermediateDir, "lunar-years.json");

  const [manifestRaw, daysRaw, lunarYearsRaw] = await Promise.all([
    readFile(manifestPath, "utf8"),
    readFile(daysPath, "utf8"),
    readFile(lunarYearsPath, "utf8"),
  ]);

  const manifest = JSON.parse(manifestRaw) as CalendarManifest;
  const lunarYears = JSON.parse(lunarYearsRaw) as LunarYearsFile;
  const days = daysRaw
    .trimEnd()
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as CalendarDayRecord);

  return {
    manifest,
    days,
    lunarYears,
    warnings: [],
  };
}

export async function writeBinaryFile(
  bytes: Uint8Array,
  outputPath: string,
): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, bytes);
}
