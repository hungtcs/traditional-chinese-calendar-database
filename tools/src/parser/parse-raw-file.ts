import {
  LUNAR_DAY_NUMBER_MAP,
  LUNAR_MONTH_NUMBER_MAP,
  SOLAR_TERM_INDEX_MAP,
  WEEKDAY_INDEX_MAP,
  getLunarYearCycle,
  type SolarTermIndex,
  type Weekday,
} from "../schema/index.js";

export type RawLunarToken =
  | { kind: "month"; month: number; isLeapMonth: boolean }
  | { kind: "day"; day: number };

export interface RawDayRow {
  /** ISO date `YYYY-MM-DD`. */
  date: string;
  gregorianYear: number;
  gregorianMonth: number;
  gregorianDay: number;
  weekday: Weekday;
  lunarToken: RawLunarToken;
  solarTerm: SolarTermIndex | null;
}

export interface ParseWarning {
  source: string;
  line: number;
  date: string;
  message: string;
}

export interface RawYearFile {
  year: number;
  stemBranch: string;
  zodiac: string;
  rows: RawDayRow[];
  dstNote: string | null;
  warnings: ParseWarning[];
}

const TITLE_REGEX = /^(\d{4})\(([^-\s]+)\s*-\s*肖(.)\)年公曆與農曆日期對照表$/;
const DATE_REGEX = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/;

/** HKO titles use both 肖犬 and 肖狗 across different years. */
const ZODIAC_ALIASES: Readonly<Record<string, string>> = {
  犬: "狗",
};

function isGregorianLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function parseLunarToken(token: string, context: string): RawLunarToken {
  if (token.startsWith("閏")) {
    const baseMonth = LUNAR_MONTH_NUMBER_MAP.get(token.slice(1));
    if (baseMonth === undefined) {
      throw new Error(`Invalid leap lunar month token "${token}" at ${context}`);
    }
    return { kind: "month", month: baseMonth, isLeapMonth: true };
  }

  const month = LUNAR_MONTH_NUMBER_MAP.get(token);
  if (month !== undefined) {
    return { kind: "month", month, isLeapMonth: false };
  }

  const day = LUNAR_DAY_NUMBER_MAP.get(token);
  if (day !== undefined) {
    return { kind: "day", day };
  }

  throw new Error(`Unknown lunar date token "${token}" at ${context}`);
}

/**
 * Parse a single Hong Kong Observatory raw text file into structured raw rows,
 * validating title metadata, Gregorian date continuity, weekday accuracy, and solar terms.
 */
export function parseRawYearText(
  content: string,
  sourceLabel = "<input>",
): RawYearFile {
  const cleaned = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const lines = cleaned.split(/\r?\n/);

  const titleLine = lines[0]?.trim();
  if (!titleLine) {
    throw new Error(`Missing title line in ${sourceLabel}`);
  }

  const titleMatch = TITLE_REGEX.exec(titleLine);
  if (!titleMatch) {
    throw new Error(`Invalid title line "${titleLine}" in ${sourceLabel}`);
  }

  const year = Number(titleMatch[1]);
  const stemBranch = titleMatch[2]!;
  const rawZodiac = titleMatch[3]!;
  const zodiac = ZODIAC_ALIASES[rawZodiac] ?? rawZodiac;

  const rows: RawDayRow[] = [];
  const warnings: ParseWarning[] = [];
  let dstNote: string | null = null;
  let prevTimestamp: number | null = null;

  const expectedCycle = getLunarYearCycle(year);
  if (
    expectedCycle.stemBranch !== stemBranch ||
    expectedCycle.zodiac !== zodiac
  ) {
    warnings.push({
      source: sourceLabel,
      line: 1,
      date: `${year}-01-01`,
      message: `Title cycle mismatch in raw file: got ${stemBranch}-肖${rawZodiac}, corrected to ${expectedCycle.stemBranch}-肖${expectedCycle.zodiac}`,
    });
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line || line.startsWith("公曆日期")) {
      continue;
    }

    if (line.startsWith("香港於") && line.includes("夏令時間")) {
      if (dstNote !== null) {
        throw new Error(`Duplicate DST note at ${sourceLabel}:${i + 1}`);
      }
      dstNote = line;
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length !== 3 && parts.length !== 4) {
      throw new Error(
        `Unexpected column count (${parts.length}) at ${sourceLabel}:${i + 1}: "${line}"`,
      );
    }

    const [dateStr, lunarStr, weekdayStr, solarTermStr] = parts as [
      string,
      string,
      string,
      string | undefined,
    ];
    const lineCtx = `${sourceLabel}:${i + 1}`;

    const dateMatch = DATE_REGEX.exec(dateStr);
    if (!dateMatch) {
      throw new Error(`Invalid Gregorian date "${dateStr}" at ${lineCtx}`);
    }

    const gYear = Number(dateMatch[1]);
    const gMonth = Number(dateMatch[2]);
    const gDay = Number(dateMatch[3]);
    if (gYear !== year) {
      throw new Error(
        `Year mismatch (${gYear} !== ${year}) at ${lineCtx}`,
      );
    }

    const utcDate = new Date(Date.UTC(gYear, gMonth - 1, gDay));
    if (
      utcDate.getUTCFullYear() !== gYear ||
      utcDate.getUTCMonth() + 1 !== gMonth ||
      utcDate.getUTCDate() !== gDay
    ) {
      throw new Error(`Non-existent calendar date "${dateStr}" at ${lineCtx}`);
    }

    const timestamp = utcDate.getTime();
    if (prevTimestamp !== null && timestamp - prevTimestamp !== 86_400_000) {
      throw new Error(`Non-consecutive date "${dateStr}" at ${lineCtx}`);
    }
    prevTimestamp = timestamp;

    const rawWeekday = WEEKDAY_INDEX_MAP.get(weekdayStr) as Weekday | undefined;
    if (rawWeekday === undefined) {
      throw new Error(`Unknown weekday "${weekdayStr}" at ${lineCtx}`);
    }
    const expectedWeekday = utcDate.getUTCDay() as Weekday;
    if (rawWeekday !== expectedWeekday) {
      warnings.push({
        source: sourceLabel,
        line: i + 1,
        date: `${gYear}-${pad2(gMonth)}-${pad2(gDay)}`,
        message: `Weekday mismatch in raw file: got ${weekdayStr} (${rawWeekday}), corrected to ${expectedWeekday}`,
      });
    }

    const lunarToken = parseLunarToken(lunarStr, lineCtx);

    let solarTerm: SolarTermIndex | null = null;
    if (solarTermStr !== undefined) {
      const idx = SOLAR_TERM_INDEX_MAP.get(solarTermStr) as
        | SolarTermIndex
        | undefined;
      if (idx === undefined) {
        throw new Error(`Unknown solar term "${solarTermStr}" at ${lineCtx}`);
      }
      solarTerm = idx;
    }

    rows.push({
      date: `${gYear}-${pad2(gMonth)}-${pad2(gDay)}`,
      gregorianYear: gYear,
      gregorianMonth: gMonth,
      gregorianDay: gDay,
      weekday: expectedWeekday,
      lunarToken,
      solarTerm,
    });
  }

  const expectedDays = isGregorianLeapYear(year) ? 366 : 365;
  if (rows.length !== expectedDays) {
    throw new Error(
      `Unexpected day count in ${sourceLabel}: got ${rows.length}, expected ${expectedDays}`,
    );
  }

  if (rows[0]!.date !== `${year}-01-01` || rows.at(-1)!.date !== `${year}-12-31`) {
    throw new Error(
      `Date range in ${sourceLabel} does not span full year (${rows[0]!.date}..${rows.at(-1)!.date})`,
    );
  }

  return {
    year,
    stemBranch: expectedCycle.stemBranch,
    zodiac: expectedCycle.zodiac,
    rows,
    dstNote,
    warnings,
  };
}
