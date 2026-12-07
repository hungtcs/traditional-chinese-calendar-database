import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseRawYearText, type RawYearFile } from "./parse-raw-file.js";
import { buildParsedDataset, type ParsedDataset } from "./resolve-calendar.js";

export interface YearRangeFilter {
  startYear: number;
  endYear: number;
}

export function parseYearFilter(expr: string): YearRangeFilter {
  const trimmed = expr.trim();
  const singleMatch = /^(\d{4})$/.exec(trimmed);
  if (singleMatch) {
    const year = Number(singleMatch[1]);
    return { startYear: year, endYear: year };
  }

  const rangeMatch = /^(\d{4})-(\d{4})$/.exec(trimmed);
  if (rangeMatch) {
    const startYear = Number(rangeMatch[1]);
    const endYear = Number(rangeMatch[2]);
    if (startYear > endYear) {
      throw new Error(`Invalid year range "${expr}": startYear > endYear`);
    }
    return { startYear, endYear };
  }

  throw new Error(
    `Invalid --year value "${expr}": expected YYYY or YYYY-YYYY (e.g. 2025 or 1901-2100)`,
  );
}

export async function parseRawDirectory(
  inputDir: string,
  yearFilter?: YearRangeFilter,
): Promise<ParsedDataset> {
  const entries = await readdir(inputDir);
  const txtFiles = entries
    .filter((name) => /^\d{4}\.txt$/.test(name))
    .map((name) => ({ name, year: Number(name.slice(0, 4)) }))
    .filter(({ year }) =>
      yearFilter
        ? year >= yearFilter.startYear && year <= yearFilter.endYear
        : true,
    )
    .sort((a, b) => a.year - b.year);

  if (txtFiles.length === 0) {
    throw new Error(`No matching YYYY.txt files found in ${inputDir}`);
  }

  const rawFiles: RawYearFile[] = await Promise.all(
    txtFiles.map(async ({ name }) => {
      const fullPath = path.join(inputDir, name);
      const content = await readFile(fullPath, "utf8");
      return parseRawYearText(content, name);
    }),
  );

  return buildParsedDataset(rawFiles);
}

export interface WriteIntermediateOptions {
  pretty?: boolean;
}

export interface WriteIntermediateResult {
  manifestPath: string;
  daysPath: string;
  lunarYearsPath: string;
}

export async function writeIntermediateDataset(
  dataset: ParsedDataset,
  outputDir: string,
  options: WriteIntermediateOptions = {},
): Promise<WriteIntermediateResult> {
  await mkdir(outputDir, { recursive: true });

  const indent = options.pretty ? 2 : 0;
  const manifestPath = path.join(outputDir, "manifest.json");
  const daysPath = path.join(outputDir, "days.ndjson");
  const lunarYearsPath = path.join(outputDir, "lunar-years.json");

  const manifestJson =
    (indent > 0
      ? JSON.stringify(dataset.manifest, null, indent)
      : JSON.stringify(dataset.manifest)) + "\n";

  const lunarYearsJson =
    (indent > 0
      ? JSON.stringify(dataset.lunarYears, null, indent)
      : JSON.stringify(dataset.lunarYears)) + "\n";

  const daysNdjson =
    dataset.days.map((day) => JSON.stringify(day)).join("\n") + "\n";

  await Promise.all([
    writeFile(manifestPath, manifestJson, "utf8"),
    writeFile(daysPath, daysNdjson, "utf8"),
    writeFile(lunarYearsPath, lunarYearsJson, "utf8"),
  ]);

  return {
    manifestPath,
    daysPath,
    lunarYearsPath,
  };
}
