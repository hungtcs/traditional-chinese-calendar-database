import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CalendarDatabase,
  formatLunarDate,
  getSolarTermName,
  getStemBranch,
  getWeekdayName,
  getZodiac,
  type SolarTermIndex,
} from "../src/index.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

interface TestVectors {
  binary: {
    path: string;
    size: number;
    crc32: string;
    startYear: number;
    endYear: number;
  };
  dates: Array<{
    gregorian: { year: number; month: number; day: number };
    date: string;
    weekday: number;
    lunar: { year: number; month: number; day: number; isLeapMonth: boolean };
    stemBranch: string;
    zodiac: string;
    solarTerm: SolarTermIndex | null;
  }>;
  solarTermsByYear: Record<string, string[]>;
  invalidGregorianDates: Array<{
    year: number;
    month: number;
    day: number;
    reason: string;
  }>;
  invalidLunarDates: Array<{
    year: number;
    month: number;
    day: number;
    isLeapMonth: boolean;
    reason: string;
  }>;
}

describe("TypeScript SDK (CalendarDatabase)", async () => {
  const vectorsRaw = await readFile(
    path.join(REPO_ROOT, "spec/test-vectors.json"),
    "utf8",
  );
  const vectors = JSON.parse(vectorsRaw) as TestVectors;

  const binBuf = await readFile(path.join(REPO_ROOT, vectors.binary.path));
  const binBytes = new Uint8Array(
    binBuf.buffer,
    binBuf.byteOffset,
    binBuf.byteLength,
  );
  const db = CalendarDatabase.fromBytes(binBytes);

  it("loads calendar.bin and matches spec metadata & CRC-32", () => {
    expect(binBytes.length).toBe(vectors.binary.size);
    expect(`0x${db.crc32.toString(16).padStart(8, "0")}`).toBe(
      vectors.binary.crc32,
    );
    expect(db.range).toEqual({
      startYear: vectors.binary.startYear,
      endYear: vectors.binary.endYear,
      startDate: `${vectors.binary.startYear}-01-01`,
      endDate: `${vectors.binary.endYear}-12-31`,
    });

    // Also supports built-in embedded database & author metadata
    const builtin = CalendarDatabase.default();
    expect(builtin.crc32).toBe(db.crc32);
    expect(builtin.metadata).toContain("Author: hungtcs");

    // Tampering with metadata bytes must fail CRC-32
    const tamperedMeta = binBytes.slice();
    tamperedMeta[tamperedMeta.length - 8]! ^= 0x01;
    expect(() => CalendarDatabase.fromBytes(tamperedMeta)).toThrow(/CRC-32/);

    // Also supports ArrayBuffer directly
    const copied = binBytes.slice().buffer;
    const fromAb = CalendarDatabase.fromBytes(copied);
    expect(fromAb.crc32).toBe(db.crc32);
  });

  it("passes all cross-language date vectors (Gregorian -> Lunar and Lunar -> Gregorian)", () => {
    for (const v of vectors.dates) {
      const fromG = db.fromGregorian(
        v.gregorian.year,
        v.gregorian.month,
        v.gregorian.day,
      );
      expect(fromG.date).toBe(v.date);
      expect(fromG.weekday).toBe(v.weekday);
      expect(fromG.lunar).toEqual(v.lunar);
      expect(fromG.solarTerm).toBe(v.solarTerm);
      expect(getStemBranch(fromG.lunar.year)).toBe(v.stemBranch);
      expect(getZodiac(fromG.lunar.year, "zh-Hant")).toBe(v.zodiac);

      // Reverse lookup must return the exact same CalendarDate
      const fromL = db.fromLunar(
        v.lunar.year,
        v.lunar.month,
        v.lunar.day,
        v.lunar.isLeapMonth,
      );
      expect(fromL).toEqual(fromG);
    }
  });

  it("passes all cross-language solar term vectors", () => {
    for (const [yearStr, expectedDates] of Object.entries(
      vectors.solarTermsByYear,
    )) {
      const year = Number(yearStr);
      const terms = db.getSolarTerms(year);
      expect(terms.map((t) => t.date)).toEqual(expectedDates);
    }
  });

  it("rejects all invalid Gregorian and Lunar dates in test vectors", () => {
    for (const bad of vectors.invalidGregorianDates) {
      expect(() => db.fromGregorian(bad.year, bad.month, bad.day)).toThrow(
        RangeError,
      );
    }
    for (const bad of vectors.invalidLunarDates) {
      expect(() =>
        db.fromLunar(bad.year, bad.month, bad.day, bad.isLeapMonth),
      ).toThrow(RangeError);
    }
  });

  it("supports Date helper, lunar year info, and zh-Hant / zh-Hans formatting", () => {
    const d = db.fromDate(new Date(Date.UTC(2025, 6, 25)), true);
    expect(d.date).toBe("2025-07-25");
    expect(formatLunarDate(d.lunar, "zh-Hant")).toBe("乙巳年閏六月初一");
    expect(formatLunarDate(d.lunar, "zh-Hans")).toBe("乙巳年闰六月初一");
    expect(formatLunarDate(db.fromGregorian(1901, 1, 1).lunar, "zh-Hans")).toBe(
      "庚子年冬月十一",
    );
    expect(formatLunarDate(db.fromGregorian(2025, 1, 1).lunar, "zh-Hans")).toBe(
      "甲辰年腊月初二",
    );
    expect(formatLunarDate(db.fromGregorian(2025, 1, 1).lunar, "zh-Hant")).toBe(
      "甲辰年臘月初二",
    );
    expect(getZodiac(2024, "zh-Hant")).toBe("龍");
    expect(getZodiac(2024, "zh-Hans")).toBe("龙");
    expect(getSolarTermName(4, "zh-Hant")).toBe("驚蟄");
    expect(getSolarTermName(4, "zh-Hans")).toBe("惊蛰");
    expect(getWeekdayName(d.weekday)).toBe("星期五");

    const y2025 = db.getLunarYearInfo(2025);
    expect(y2025.springFestival).toBe("2025-01-29");
    expect(y2025.leapMonth).toBe(6);
    expect(y2025.monthDays).toHaveLength(13);
    expect(y2025.totalDays).toBe(384);
  });

  it("matches all 73,049 days in days.ndjson for BOTH fromGregorian and fromLunar", async () => {
    const ndjson = await readFile(
      path.join(REPO_ROOT, "data/intermediate/days.ndjson"),
      "utf8",
    );
    const lines = ndjson.trimEnd().split("\n");
    expect(lines).toHaveLength(73049);

    for (const line of lines) {
      const expected = JSON.parse(line) as {
        date: string;
        weekday: number;
        lunar: {
          year: number;
          month: number;
          day: number;
          isLeapMonth: boolean;
        };
        solarTerm: SolarTermIndex | null;
      };
      const [y, m, d] = expected.date.split("-").map(Number) as [
        number,
        number,
        number,
      ];

      const fromG = db.fromGregorian(y, m, d);
      expect(fromG.weekday).toBe(expected.weekday);
      expect(fromG.lunar).toEqual(expected.lunar);
      expect(fromG.solarTerm).toBe(expected.solarTerm);

      const fromL = db.fromLunar(
        expected.lunar.year,
        expected.lunar.month,
        expected.lunar.day,
        expected.lunar.isLeapMonth,
      );
      expect(fromL.date).toBe(expected.date);
    }
  });

  it("rejects corrupted binary files", () => {
    expect(() => CalendarDatabase.fromBytes(new Uint8Array(12))).toThrow(
      /too short/,
    );
    const corrupted = binBytes.slice();
    corrupted[50] = corrupted[50]! ^ 0xff;
    expect(() => CalendarDatabase.fromBytes(corrupted)).toThrow(
      /CRC-32 mismatch/,
    );
  });
});
