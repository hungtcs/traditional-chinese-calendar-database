import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS } from "../paths.js";
import {
  parseRawDirectory,
  parseYearFilter,
  writeIntermediateDataset,
} from "../parser/index.js";

export const parseCommand = defineCommand({
  meta: {
    name: "parse",
    description:
      "Parse raw Hong Kong Observatory text files into intermediate JSON / NDJSON",
  },
  args: {
    input: {
      type: "string",
      alias: "i",
      description: "Directory containing raw .txt files",
      default: DEFAULT_PATHS.rawDir,
    },
    output: {
      type: "string",
      alias: "o",
      description: "Output directory for intermediate files",
      default: DEFAULT_PATHS.intermediateDir,
    },
    year: {
      type: "string",
      alias: "y",
      description: "Optional year filter (e.g. 2025 or 1901-2100)",
    },
    pretty: {
      type: "boolean",
      description: "Pretty-print manifest.json and lunar-years.json",
      default: true,
    },
  },
  async run({ args }) {
    const start = performance.now();
    const inputDir = path.resolve(args.input);
    const outputDir = path.resolve(args.output);
    const yearFilter = args.year ? parseYearFilter(args.year) : undefined;

    const dataset = await parseRawDirectory(inputDir, yearFilter);
    const written = await writeIntermediateDataset(dataset, outputDir, {
      pretty: args.pretty,
    });

    const elapsedMs = (performance.now() - start).toFixed(1);
    const completeLunarYears = dataset.lunarYears.years.filter(
      (y) => y.isComplete,
    ).length;
    const dstCount = Object.keys(dataset.manifest.dstNotes).length;

    console.log(
      `Parsed ${dataset.manifest.range.startYear}-${dataset.manifest.range.endYear} ` +
        `(${dataset.manifest.range.totalDays} days, ${completeLunarYears} complete lunar years, ${dstCount} DST notes) ` +
        `in ${elapsedMs}ms`,
    );
    console.log(`  manifest:    ${written.manifestPath}`);
    console.log(`  days:        ${written.daysPath}`);
    console.log(`  lunar-years: ${written.lunarYearsPath}`);

    if (dataset.warnings.length > 0) {
      const bySource = new Map<string, number>();
      for (const w of dataset.warnings) {
        bySource.set(w.source, (bySource.get(w.source) ?? 0) + 1);
      }
      const summary = [...bySource.entries()]
        .map(([src, count]) => `${src} (${count})`)
        .join(", ");
      console.warn(
        `Warnings: ${dataset.warnings.length} raw data discrepancies auto-corrected [${summary}]`,
      );
    }
  },
});
