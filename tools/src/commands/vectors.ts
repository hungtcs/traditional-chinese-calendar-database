import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { defineCommand } from "citty";
import { DEFAULT_PATHS, REPO_ROOT } from "../paths.js";
import { ReferenceBinaryReader } from "../encoder/index.js";
import { getLunarYearCycle, type SolarTermIndex } from "../schema/index.js";

const SAMPLE_DATES = [
  "1901-01-01",
  "1901-01-06",
  "1901-01-19",
  "1901-01-20",
  "1901-02-18",
  "1901-02-19",
  "1904-02-29",
  "1949-10-01",
  "1966-01-21",
  "1985-02-20",
  "2000-01-01",
  "2000-02-29",
  "2008-08-08",
  "2020-01-25",
  "2023-03-22",
  "2024-02-29",
  "2025-01-01",
  "2025-01-05",
  "2025-01-29",
  "2025-07-25",
  "2033-12-22",
  "2034-01-01",
  "2034-01-20",
  "2051-01-01",
  "2051-12-31",
  "2058-01-24",
  "2096-02-29",
  "2100-02-08",
  "2100-02-09",
  "2100-12-30",
  "2100-12-31",
] as const;

export const vectorsCommand = defineCommand({
  meta: {
    name: "vectors",
    description:
      "Generate cross-language test vectors (spec/test-vectors.json) from calendar.bin",
  },
  args: {
    binary: {
      type: "string",
      alias: "b",
      description: "Path to the compact binary file",
      default: DEFAULT_PATHS.binaryFile,
    },
    output: {
      type: "string",
      alias: "o",
      description: "Output path for test-vectors.json",
      default: path.join(REPO_ROOT, "spec/test-vectors.json"),
    },
  },
  async run({ args }) {
    const binaryFile = path.resolve(args.binary);
    const outputFile = path.resolve(args.output);

    const raw = await readFile(binaryFile);
    const bin = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    const reader = new ReferenceBinaryReader(bin);

    const dates = SAMPLE_DATES.map((iso) => {
      const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
      const rec = reader.lookupDate(y, m, d);
      const cycle = getLunarYearCycle(rec.lunar.year);
      return {
        gregorian: { year: y, month: m, day: d },
        date: rec.date,
        weekday: rec.weekday,
        lunar: rec.lunar,
        stemBranch: cycle.stemBranch,
        zodiac: cycle.zodiac,
        solarTerm: rec.solarTerm,
      };
    });

    const solarTermsByYear: Record<string, string[]> = {};
    for (const y of [1901, 2025, 2051, 2100]) {
      solarTermsByYear[String(y)] = Array.from({ length: 24 }, (_, t) => {
        const month = (t >> 1) + 1;
        const day = reader.getSolarTermDay(y, t as SolarTermIndex);
        return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      });
    }

    const payload = {
      schemaVersion: 1,
      binary: {
        path: "data/dist/calendar.bin",
        size: bin.length,
        crc32: `0x${reader.header.crc32.toString(16).padStart(8, "0")}`,
        startYear: reader.header.startYear,
        endYear: reader.header.endYear,
        metadata: reader.header.metadata,
      },
      dates,
      solarTermsByYear,
      invalidGregorianDates: [
        { year: 1900, month: 12, day: 31, reason: "before startYear" },
        { year: 2101, month: 1, day: 1, reason: "after endYear" },
        { year: 2025, month: 2, day: 29, reason: "non-leap year Feb 29" },
        { year: 2100, month: 2, day: 29, reason: "century non-leap year Feb 29" },
        { year: 2025, month: 4, day: 31, reason: "April has 30 days" },
      ],
      invalidLunarDates: [
        {
          year: 2025,
          month: 5,
          day: 1,
          isLeapMonth: true,
          reason: "2025 leap month is 6, not 5",
        },
        {
          year: 2025,
          month: 2,
          day: 30,
          isLeapMonth: false,
          reason: "2025 lunar month 2 has 29 days",
        },
        {
          year: 1900,
          month: 11,
          day: 10,
          isLeapMonth: false,
          reason: "before 1901-01-01 coverage",
        },
        {
          year: 2100,
          month: 12,
          day: 2,
          isLeapMonth: false,
          reason: "after 2100-12-31 coverage",
        },
        {
          year: 2025,
          month: 13,
          day: 1,
          isLeapMonth: false,
          reason: "month out of range",
        },
      ],
    };

    await mkdir(path.dirname(outputFile), { recursive: true });
    await writeFile(outputFile, JSON.stringify(payload, null, 2) + "\n", "utf8");
    console.log(
      `Generated ${dates.length} date vectors -> ${outputFile}`,
    );
  },
});
