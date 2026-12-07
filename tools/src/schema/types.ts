/**
 * 0 = Sunday, 1 = Monday, ..., 6 = Saturday (matches JS Date.prototype.getDay()).
 */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * 0 = 小寒, 1 = 大寒, ..., 23 = 冬至.
 */
export type SolarTermIndex =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20
  | 21
  | 22
  | 23;

export interface LunarDate {
  /** Numeric lunar year (e.g. 2024 for 2025-01-01 before Spring Festival). */
  year: number;
  /** Lunar month 1..12. */
  month: number;
  /** Lunar day 1..30. */
  day: number;
  /** Whether this month is a leap (intercalary) month. */
  isLeapMonth: boolean;
}

/**
 * Single line record in `data/intermediate/days.ndjson`.
 */
export interface CalendarDayRecord {
  /** ISO 8601 Gregorian date string `YYYY-MM-DD`. */
  date: string;
  /** Day of week: 0 = Sunday .. 6 = Saturday. */
  weekday: Weekday;
  /** Corresponding lunar date. */
  lunar: LunarDate;
  /** 0..23 solar term index if a solar term falls on this day, otherwise null. */
  solarTerm: SolarTermIndex | null;
}

/**
 * Aggregated lunar year summary entry in `data/intermediate/lunar-years.json`.
 */
export interface LunarYearRecord {
  /** Numeric lunar year. */
  lunarYear: number;
  /** Gregorian ISO date (`YYYY-MM-DD`) of 正月初一 (null if before dataset start). */
  springFestival: string | null;
  /** Leap month number (1..12), or null if this lunar year has no leap month. */
  leapMonth: number | null;
  /**
   * Length (29 or 30) of each lunar month in chronological order.
   * For complete years: 12 entries (regular year) or 13 entries (leap year).
   * For partial boundary years (e.g. 1900 tail / 2100 head): only observed days per month are recorded.
   */
  monthDays: number[];
  /** Total days observed for this lunar year in the dataset. */
  totalDays: number;
  /** True when the entire lunar year (正月初一 through 除夕) is covered by the dataset. */
  isComplete: boolean;
}

export interface LunarYearsFile {
  schemaVersion: 1;
  range: {
    startYear: number;
    endYear: number;
  };
  years: LunarYearRecord[];
}

export interface CalendarManifest {
  schemaVersion: 1;
  source: string;
  range: {
    startDate: string;
    endDate: string;
    startYear: number;
    endYear: number;
    totalDays: number;
  };
  solarTermNames: readonly string[];
  dstNotes: Record<string, string>;
}
