import {
  SCHEMA_VERSION,
  SOLAR_TERMS,
  type CalendarDayRecord,
  type CalendarManifest,
  type LunarDate,
  type LunarYearRecord,
  type LunarYearsFile,
} from "../schema/index.js";
import type { ParseWarning, RawDayRow, RawYearFile } from "./parse-raw-file.js";

export interface ParsedDataset {
  manifest: CalendarManifest;
  days: CalendarDayRecord[];
  lunarYears: LunarYearsFile;
  warnings: ParseWarning[];
}

function inferInitialLunarState(rows: RawDayRow[]): {
  year: number;
  month: number;
  isLeapMonth: boolean;
} {
  const firstRow = rows[0];
  if (!firstRow) {
    throw new Error("Cannot infer lunar state from empty dataset");
  }

  if (firstRow.lunarToken.kind === "month") {
    const { month, isLeapMonth } = firstRow.lunarToken;
    const lunarYear =
      month === 1 ? firstRow.gregorianYear : firstRow.gregorianYear - 1;
    return { year: lunarYear, month, isLeapMonth };
  }

  // Scan forward to the first month boundary (day === 1)
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.lunarToken.kind === "month") {
      const nextMonth = row.lunarToken.month;
      const nextIsLeap = row.lunarToken.isLeapMonth;

      if (nextIsLeap) {
        // The month immediately preceding a leap month X is regular month X of the same lunar year
        const lunarYear =
          nextMonth === 1 ? row.gregorianYear : row.gregorianYear - 1;
        return { year: lunarYear, month: nextMonth, isLeapMonth: false };
      }

      if (nextMonth === 1) {
        // Immediately before 正月 is 十二月 of the previous lunar year
        return {
          year: row.gregorianYear - 1,
          month: 12,
          isLeapMonth: false,
        };
      }

      // Immediately before regular month M (e.g. 十二月 on 1901-01-20) is month M-1 of the previous lunar year
      return {
        year: row.gregorianYear - 1,
        month: nextMonth - 1,
        isLeapMonth: false,
      };
    }
  }

  throw new Error(
    `Could not find any lunar month marker to infer initial lunar state starting at ${firstRow.date}`,
  );
}

function resolveDays(yearFiles: RawYearFile[]): CalendarDayRecord[] {
  const sorted = [...yearFiles].sort((a, b) => a.year - b.year);
  if (sorted.length === 0) {
    throw new Error("No raw year files provided");
  }

  // Ensure years are consecutive
  for (let i = 1; i < sorted.length; i++) {
    const prevYear = sorted[i - 1]!.year;
    const currYear = sorted[i]!.year;
    if (currYear !== prevYear + 1) {
      throw new Error(
        `Non-consecutive raw year files: ${prevYear} followed by ${currYear}`,
      );
    }
  }

  const allRows = sorted.flatMap((file) => file.rows);
  const initialState = inferInitialLunarState(allRows);

  const days: CalendarDayRecord[] = [];
  let prevLunar: LunarDate | null = null;

  for (const row of allRows) {
    let lunar: LunarDate;

    if (prevLunar === null) {
      if (row.lunarToken.kind === "month") {
        lunar = {
          year: initialState.year,
          month: row.lunarToken.month,
          day: 1,
          isLeapMonth: row.lunarToken.isLeapMonth,
        };
      } else {
        lunar = {
          year: initialState.year,
          month: initialState.month,
          day: row.lunarToken.day,
          isLeapMonth: initialState.isLeapMonth,
        };
      }
    } else if (row.lunarToken.kind === "month") {
      // Transition to a new lunar month
      if (prevLunar.day !== 29 && prevLunar.day !== 30) {
        throw new Error(
          `Invalid lunar month length (${prevLunar.day} days) before ${row.date}`,
        );
      }

      const { month, isLeapMonth } = row.lunarToken;
      let nextYear = prevLunar.year;

      if (isLeapMonth) {
        if (prevLunar.isLeapMonth || prevLunar.month !== month) {
          throw new Error(
            `Invalid leap month transition at ${row.date}: prev=${prevLunar.month}(leap=${prevLunar.isLeapMonth}), next=閏${month}`,
          );
        }
      } else if (month === 1) {
        if (prevLunar.month !== 12) {
          throw new Error(
            `Expected month 12 before 正月 at ${row.date}, got month ${prevLunar.month}`,
          );
        }
        nextYear = prevLunar.year + 1;
        if (nextYear !== row.gregorianYear) {
          throw new Error(
            `Spring Festival year mismatch at ${row.date}: computed lunar year ${nextYear}, gregorian year ${row.gregorianYear}`,
          );
        }
      } else {
        if (month !== prevLunar.month + 1) {
          throw new Error(
            `Non-sequential lunar month at ${row.date}: prev=${prevLunar.month}, next=${month}`,
          );
        }
      }

      lunar = {
        year: nextYear,
        month,
        day: 1,
        isLeapMonth,
      };
    } else {
      const nextDay = row.lunarToken.day;
      if (nextDay !== prevLunar.day + 1) {
        throw new Error(
          `Non-consecutive lunar day at ${row.date}: prev=${prevLunar.day}, next=${nextDay}`,
        );
      }
      if (nextDay > 30) {
        throw new Error(`Lunar day out of range (${nextDay}) at ${row.date}`);
      }
      lunar = {
        year: prevLunar.year,
        month: prevLunar.month,
        day: nextDay,
        isLeapMonth: prevLunar.isLeapMonth,
      };
    }

    days.push({
      date: row.date,
      weekday: row.weekday,
      lunar,
      solarTerm: row.solarTerm,
    });
    prevLunar = lunar;
  }

  return days;
}

function buildLunarYears(days: CalendarDayRecord[]): LunarYearsFile {
  const byLunarYear = new Map<number, CalendarDayRecord[]>();
  for (const day of days) {
    let bucket = byLunarYear.get(day.lunar.year);
    if (!bucket) {
      bucket = [];
      byLunarYear.set(day.lunar.year, bucket);
    }
    bucket.push(day);
  }

  const lunarYearKeys = [...byLunarYear.keys()].sort((a, b) => a - b);
  const lastDatasetDate = days.at(-1)!.date;
  const years: LunarYearRecord[] = [];

  for (const lunarYear of lunarYearKeys) {
    const yearDays = byLunarYear.get(lunarYear)!;
    const first = yearDays[0]!;
    const last = yearDays.at(-1)!;

    const startsAtSpringFestival =
      first.lunar.month === 1 &&
      !first.lunar.isLeapMonth &&
      first.lunar.day === 1;

    // A lunar year is complete if it starts on 正月初一 and does not terminate at the end of the dataset
    const isComplete = startsAtSpringFestival && last.date !== lastDatasetDate;

    const springFestival = startsAtSpringFestival ? first.date : null;
    let leapMonth: number | null = null;
    const monthDays: number[] = [];

    let currentKey: string | null = null;
    let currentCount = 0;

    for (const d of yearDays) {
      const key = `${d.lunar.month}:${d.lunar.isLeapMonth ? "L" : "R"}`;
      if (d.lunar.isLeapMonth) {
        if (leapMonth !== null && leapMonth !== d.lunar.month) {
          throw new Error(
            `Multiple leap months (${leapMonth}, ${d.lunar.month}) in lunar year ${lunarYear}`,
          );
        }
        leapMonth = d.lunar.month;
      }

      if (key !== currentKey) {
        if (currentKey !== null) {
          monthDays.push(currentCount);
        }
        currentKey = key;
        currentCount = 1;
      } else {
        currentCount += 1;
      }
    }
    if (currentKey !== null) {
      monthDays.push(currentCount);
    }

    if (isComplete) {
      const expectedMonthCount = leapMonth !== null ? 13 : 12;
      if (monthDays.length !== expectedMonthCount) {
        throw new Error(
          `Invalid month count (${monthDays.length}) for complete lunar year ${lunarYear}`,
        );
      }
      for (const length of monthDays) {
        if (length !== 29 && length !== 30) {
          throw new Error(
            `Invalid month length (${length}) in complete lunar year ${lunarYear}`,
          );
        }
      }
    }

    years.push({
      lunarYear,
      springFestival,
      leapMonth,
      monthDays,
      totalDays: yearDays.length,
      isComplete,
    });
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    range: {
      startYear: lunarYearKeys[0]!,
      endYear: lunarYearKeys.at(-1)!,
    },
    years,
  };
}

/**
 * Resolve and cross-validate a contiguous set of raw HKO year files into
 * the canonical intermediate dataset (manifest, daily records, and lunar year summaries).
 */
export function buildParsedDataset(yearFiles: RawYearFile[]): ParsedDataset {
  const sorted = [...yearFiles].sort((a, b) => a.year - b.year);
  const days = resolveDays(sorted);
  const lunarYears = buildLunarYears(days);

  const dstNotes: Record<string, string> = {};
  for (const file of sorted) {
    if (file.dstNote !== null) {
      dstNotes[String(file.year)] = file.dstNote;
    }
  }

  const manifest: CalendarManifest = {
    schemaVersion: SCHEMA_VERSION,
    source: "Hong Kong Observatory (HKO)",
    range: {
      startDate: days[0]!.date,
      endDate: days.at(-1)!.date,
      startYear: sorted[0]!.year,
      endYear: sorted.at(-1)!.year,
      totalDays: days.length,
    },
    solarTermNames: [...SOLAR_TERMS],
    dstNotes,
  };

  const warnings = sorted.flatMap((file) => file.warnings);

  return {
    manifest,
    days,
    lunarYears,
    warnings,
  };
}
