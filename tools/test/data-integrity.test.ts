import { describe, expect, it } from "vitest";
import {
  DEFAULT_PATHS,
  parseRawDirectory,
  type CalendarDayRecord,
} from "../src/index.js";

function addUtcDays(isoDate: string, offsetDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function toUtcTimestamp(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

describe("200-year dataset integrity (1901-2100)", async () => {
  const dataset = await parseRawDirectory(DEFAULT_PATHS.rawDir);
  const byDate = new Map<string, CalendarDayRecord>(
    dataset.days.map((d) => [d.date, d]),
  );

  it("maintains strict Gregorian timeline continuity and accurate weekdays across all 73,049 days", () => {
    expect(dataset.days).toHaveLength(73049);
    expect(dataset.days[0]?.date).toBe("1901-01-01");
    expect(dataset.days.at(-1)?.date).toBe("2100-12-31");

    let feb29Count = 0;
    for (let i = 0; i < dataset.days.length; i++) {
      const curr = dataset.days[i]!;
      const ts = toUtcTimestamp(curr.date);

      if (i > 0) {
        const prevTs = toUtcTimestamp(dataset.days[i - 1]!.date);
        expect(ts - prevTs).toBe(86_400_000);
      }

      const expectedWeekday = new Date(ts).getUTCDay();
      expect(curr.weekday).toBe(expectedWeekday);

      if (curr.date.endsWith("-02-29")) {
        feb29Count += 1;
      }
    }

    // 1904..2096 every 4 years = 49 leap years (2100 is NOT a leap year)
    expect(feb29Count).toBe(49);
    expect(byDate.has("2000-02-29")).toBe(true);
    expect(byDate.has("2100-02-29")).toBe(false);
  });

  it("maintains a strict 1-to-1 bijection between Gregorian and Lunar dates", () => {
    const seenLunarKeys = new Set<string>();
    for (const day of dataset.days) {
      const { year, month, day: lDay, isLeapMonth } = day.lunar;
      expect(month).toBeGreaterThanOrEqual(1);
      expect(month).toBeLessThanOrEqual(12);
      expect(lDay).toBeGreaterThanOrEqual(1);
      expect(lDay).toBeLessThanOrEqual(30);

      const key = `${year}-${month}-${isLeapMonth ? "L" : "R"}-${lDay}`;
      expect(seenLunarKeys.has(key)).toBe(false);
      seenLunarKeys.add(key);
    }
    expect(seenLunarKeys.size).toBe(dataset.days.length);
  });

  it("satisfies astronomical invariants (Winter Solstice in month 11, no Zhongqi in leap months, 14-16 day solar term gaps)", () => {
    const solarTermTimestamps: number[] = [];
    let winterSolsticeCount = 0;

    for (const day of dataset.days) {
      if (day.solarTerm !== null) {
        solarTermTimestamps.push(toUtcTimestamp(day.date));

        // Winter Solstice (index 23) must always fall in regular lunar month 11 (冬月)
        if (day.solarTerm === 23) {
          winterSolsticeCount += 1;
          expect(day.lunar.month).toBe(11);
          expect(day.lunar.isLeapMonth).toBe(false);
        }

        // Odd solarTerm indices (1, 3, ..., 23) are 中氣 (Major Solar Terms).
        // Under 無中氣置閏法, no leap month may contain a 中氣.
        if (day.lunar.isLeapMonth) {
          expect(day.solarTerm % 2).toBe(0);
        }
      }
    }

    expect(winterSolsticeCount).toBe(200);
    expect(solarTermTimestamps).toHaveLength(200 * 24);

    for (let i = 1; i < solarTermTimestamps.length; i++) {
      const gapDays =
        (solarTermTimestamps[i]! - solarTermTimestamps[i - 1]!) / 86_400_000;
      expect(gapDays).toBeGreaterThanOrEqual(14);
      expect(gapDays).toBeLessThanOrEqual(16);
    }
  });

  it("satisfies lunar year structural invariants (Spring Festival window & year lengths)", () => {
    const completeYears = dataset.lunarYears.years.filter((y) => y.isComplete);
    expect(completeYears).toHaveLength(199); // 1901..2099

    for (const y of dataset.lunarYears.years) {
      if (y.springFestival !== null) {
        const mmdd = y.springFestival.slice(5);
        expect(mmdd >= "01-21" && mmdd <= "02-20").toBe(true);
      }

      if (y.isComplete) {
        if (y.leapMonth === null) {
          expect(y.monthDays).toHaveLength(12);
          expect(y.totalDays).toBeGreaterThanOrEqual(353);
          expect(y.totalDays).toBeLessThanOrEqual(355);
        } else {
          expect(y.monthDays).toHaveLength(13);
          expect(y.totalDays).toBeGreaterThanOrEqual(383);
          expect(y.totalDays).toBeLessThanOrEqual(385);
        }
      }
    }
  });

  it("losslessly reconstructs every day of lunar years 1901-2099 from lunar-years.json alone", () => {
    let reconstructedCount = 0;

    for (const ly of dataset.lunarYears.years) {
      if (!ly.isComplete || ly.springFestival === null) {
        continue;
      }

      // Build ordered (month, isLeapMonth) sequence
      const months: Array<{ month: number; isLeapMonth: boolean; length: number }> =
        [];
      let idx = 0;
      for (let m = 1; m <= 12; m++) {
        months.push({
          month: m,
          isLeapMonth: false,
          length: ly.monthDays[idx++]!,
        });
        if (ly.leapMonth === m) {
          months.push({
            month: m,
            isLeapMonth: true,
            length: ly.monthDays[idx++]!,
          });
        }
      }
      expect(idx).toBe(ly.monthDays.length);

      let offset = 0;
      for (const seg of months) {
        for (let d = 1; d <= seg.length; d++) {
          const isoDate = addUtcDays(ly.springFestival, offset++);
          const actual = byDate.get(isoDate);
          expect(actual).toBeDefined();
          expect(actual!.lunar).toEqual({
            year: ly.lunarYear,
            month: seg.month,
            day: d,
            isLeapMonth: seg.isLeapMonth,
          });
          reconstructedCount += 1;
        }
      }
      expect(offset).toBe(ly.totalDays);
    }

    // Covers 1901-02-19 through 2100-02-08 (all 199 complete lunar years)
    expect(reconstructedCount).toBeGreaterThan(72_600);
  });

  it("matches well-known historical and future anchor dates", () => {
    const anchors: Array<{
      date: string;
      weekday: number;
      lunar: { year: number; month: number; day: number; isLeapMonth: boolean };
      solarTerm: number | null;
    }> = [
      // PRC Founding Day: 1949-10-01 = 己丑年八月初十 (Saturday)
      {
        date: "1949-10-01",
        weekday: 6,
        lunar: { year: 1949, month: 8, day: 10, isLeapMonth: false },
        solarTerm: null,
      },
      // Y2K: 2000-01-01 = 己卯年十一月廿五 (Saturday)
      {
        date: "2000-01-01",
        weekday: 6,
        lunar: { year: 1999, month: 11, day: 25, isLeapMonth: false },
        solarTerm: null,
      },
      // Beijing Olympics Opening: 2008-08-08 = 戊子年七月初八 (Friday)
      {
        date: "2008-08-08",
        weekday: 5,
        lunar: { year: 2008, month: 7, day: 8, isLeapMonth: false },
        solarTerm: null,
      },
      // 2020 Spring Festival: 2020-01-25 = 庚子年正月初一 (Saturday)
      {
        date: "2020-01-25",
        weekday: 6,
        lunar: { year: 2020, month: 1, day: 1, isLeapMonth: false },
        solarTerm: null,
      },
      // 2023 Leap 2nd month: 2023-03-22 = 癸卯年閏二月初一 (Wednesday)
      {
        date: "2023-03-22",
        weekday: 3,
        lunar: { year: 2023, month: 2, day: 1, isLeapMonth: true },
        solarTerm: null,
      },
      // Rare 2033 Leap 11th month: 2033-12-22 = 癸丑年閏十一月初一 (Thursday)
      {
        date: "2033-12-22",
        weekday: 4,
        lunar: { year: 2033, month: 11, day: 1, isLeapMonth: true },
        solarTerm: null,
      },
      // End of dataset: 2100-12-31 = 庚申年十二月初一 (Friday)
      {
        date: "2100-12-31",
        weekday: 5,
        lunar: { year: 2100, month: 12, day: 1, isLeapMonth: false },
        solarTerm: null,
      },
    ];

    for (const anchor of anchors) {
      expect(byDate.get(anchor.date)).toEqual(anchor);
    }
  });
});
