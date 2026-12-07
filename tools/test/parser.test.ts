import { describe, expect, it } from "vitest";
import {
  DEFAULT_PATHS,
  getLunarYearCycle,
  parseRawDirectory,
  parseRawYearText,
  parseYearFilter,
} from "../src/index.js";

describe("schema helpers", () => {
  it("computes stem-branch and zodiac accurately", () => {
    expect(getLunarYearCycle(1900)).toEqual({ stemBranch: "庚子", zodiac: "鼠" });
    expect(getLunarYearCycle(1901)).toEqual({ stemBranch: "辛丑", zodiac: "牛" });
    expect(getLunarYearCycle(1984)).toEqual({ stemBranch: "甲子", zodiac: "鼠" });
    expect(getLunarYearCycle(2025)).toEqual({ stemBranch: "乙巳", zodiac: "蛇" });
    expect(getLunarYearCycle(2100)).toEqual({ stemBranch: "庚申", zodiac: "猴" });
  });

  it("parses year filter expressions", () => {
    expect(parseYearFilter("2025")).toEqual({ startYear: 2025, endYear: 2025 });
    expect(parseYearFilter("1901-2100")).toEqual({
      startYear: 1901,
      endYear: 2100,
    });
    expect(() => parseYearFilter("2025-2020")).toThrow();
    expect(() => parseYearFilter("abc")).toThrow();
  });
});

describe("parseRawYearText validation", () => {
  it("rejects malformed title line", () => {
    const bad = "Invalid header line\n";
    expect(() => parseRawYearText(bad, "bad.txt")).toThrow(/Invalid title line/);
  });

  it("rejects unknown weekday token", () => {
    const bad = [
      "2025(乙巳 - 肖蛇)年公曆與農曆日期對照表",
      "",
      "公曆日期              農曆日期    星期        節氣",
      "2025年1月1日          初二        星期八",
    ].join("\n");
    expect(() => parseRawYearText(bad, "bad.txt")).toThrow(/Unknown weekday/);
  });

  it("auto-corrects and records warnings for HKO 2051 weekday offset and 2058 title typo", async () => {
    const single2051 = await parseRawDirectory(DEFAULT_PATHS.rawDir, {
      startYear: 2051,
      endYear: 2051,
    });
    expect(single2051.warnings).toHaveLength(365);
    expect(single2051.days[0]).toMatchObject({
      date: "2051-01-01",
      weekday: 0, // Sunday (raw HKO 2051.txt mistakenly says 星期六)
    });

    const single2058 = await parseRawDirectory(DEFAULT_PATHS.rawDir, {
      startYear: 2058,
      endYear: 2058,
    });
    expect(single2058.warnings).toHaveLength(1);
    expect(single2058.warnings[0]?.message).toContain("丙寅");
    expect(single2058.warnings[0]?.message).toContain("戊寅");
  });
});

describe("full HKO dataset (1901-2100)", () => {
  it("parses and validates all 200 raw files with zero anomalies", async () => {
    const dataset = await parseRawDirectory(DEFAULT_PATHS.rawDir);

    expect(dataset.manifest.schemaVersion).toBe(1);
    expect(dataset.manifest.range).toEqual({
      startDate: "1901-01-01",
      endDate: "2100-12-31",
      startYear: 1901,
      endYear: 2100,
      totalDays: 73049,
    });
    expect(dataset.days).toHaveLength(73049);
    expect(Object.keys(dataset.manifest.dstNotes)).toHaveLength(37);
    expect(dataset.manifest.dstNotes["1941"]).toContain("夏令時間");
    expect(dataset.manifest.dstNotes["1979"]).toContain("夏令時間");

    const byDate = new Map(dataset.days.map((d) => [d.date, d]));

    // 1901 boundary: before 1901 Spring Festival belongs to lunar 1900-11
    expect(byDate.get("1901-01-01")).toEqual({
      date: "1901-01-01",
      weekday: 2,
      lunar: { year: 1900, month: 11, day: 11, isLeapMonth: false },
      solarTerm: null,
    });
    expect(byDate.get("1901-01-06")?.solarTerm).toBe(0); // 小寒
    expect(byDate.get("1901-01-20")?.lunar).toEqual({
      year: 1900,
      month: 12,
      day: 1,
      isLeapMonth: false,
    });
    expect(byDate.get("1901-02-19")).toEqual({
      date: "1901-02-19",
      weekday: 2,
      lunar: { year: 1901, month: 1, day: 1, isLeapMonth: false },
      solarTerm: 3, // 雨水
    });

    // 2025 spot checks (including leap 6th month)
    expect(byDate.get("2025-01-01")).toEqual({
      date: "2025-01-01",
      weekday: 3,
      lunar: { year: 2024, month: 12, day: 2, isLeapMonth: false },
      solarTerm: null,
    });
    expect(byDate.get("2025-01-29")).toEqual({
      date: "2025-01-29",
      weekday: 3,
      lunar: { year: 2025, month: 1, day: 1, isLeapMonth: false },
      solarTerm: null,
    });
    expect(byDate.get("2025-07-25")).toEqual({
      date: "2025-07-25",
      weekday: 5,
      lunar: { year: 2025, month: 6, day: 1, isLeapMonth: true },
      solarTerm: null,
    });

    // Every Gregorian year 1901..2100 has all 24 solar terms (0..23) in order
    const solarTermsByYear = new Map<number, number[]>();
    for (const day of dataset.days) {
      if (day.solarTerm !== null) {
        const y = Number(day.date.slice(0, 4));
        const list = solarTermsByYear.get(y) ?? [];
        list.push(day.solarTerm);
        solarTermsByYear.set(y, list);
      }
    }
    expect(solarTermsByYear.size).toBe(200);
    const expectedOrder = Array.from({ length: 24 }, (_, i) => i);
    for (const [, terms] of solarTermsByYear) {
      expect(terms).toEqual(expectedOrder);
    }

    // Lunar years structure
    expect(dataset.lunarYears.range).toEqual({ startYear: 1900, endYear: 2100 });
    const lunarByYear = new Map(
      dataset.lunarYears.years.map((y) => [y.lunarYear, y]),
    );
    expect(lunarByYear.get(1900)?.isComplete).toBe(false);
    expect(lunarByYear.get(1900)?.springFestival).toBeNull();
    expect(lunarByYear.get(2100)?.isComplete).toBe(false);
    expect(lunarByYear.get(2100)?.springFestival).not.toBeNull();

    const completeYears = dataset.lunarYears.years.filter((y) => y.isComplete);
    expect(completeYears).toHaveLength(199); // 1901..2099

    const lunar2025 = lunarByYear.get(2025)!;
    expect(lunar2025.springFestival).toBe("2025-01-29");
    expect(lunar2025.leapMonth).toBe(6);
    expect(lunar2025.monthDays).toHaveLength(13);
    expect(lunar2025.totalDays).toBe(384);
  });

  it("matches full dataset when parsing a single filtered year", async () => {
    const full = await parseRawDirectory(DEFAULT_PATHS.rawDir);
    const single = await parseRawDirectory(DEFAULT_PATHS.rawDir, {
      startYear: 2025,
      endYear: 2025,
    });

    const full2025 = full.days.filter((d) => d.date.startsWith("2025-"));
    expect(single.days).toEqual(full2025);
  });
});
