export type Locale = "zh-Hant" | "zh-Hans";
/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** 0 = 小寒, 1 = 大寒, ..., 23 = 冬至. */
export type SolarTermIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23;
export interface GregorianDate {
  year: number;
  month: number;
  day: number;
}
export interface LunarDate {
  year: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
}
export interface CalendarDate {
  /** ISO 8601 date string `YYYY-MM-DD`. */
  date: string;
  gregorian: GregorianDate;
  weekday: Weekday;
  lunar: LunarDate;
  /** Heavenly stem index 0..9 (0 = 甲 .. 9 = 癸). */
  stemIndex: number;
  /** Earthly branch / zodiac index 0..11 (0 = 子/鼠 .. 11 = 亥/豬). */
  branchIndex: number;
  /** 0..23 if a solar term falls on this date, otherwise null. */
  solarTerm: SolarTermIndex | null;
}
export interface SolarTermDate {
  index: SolarTermIndex;
  date: string;
  gregorian: GregorianDate;
}
export interface LunarYearInfo {
  lunarYear: number;
  springFestival: string;
  springFestivalGregorian: GregorianDate;
  leapMonth: number | null;
  monthDays: number[];
  totalDays: number;
  stemIndex: number;
  branchIndex: number;
}
export interface CalendarRange {
  startYear: number;
  endYear: number;
  startDate: string;
  endDate: string;
}
export declare const HEAVENLY_STEMS: readonly ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
export declare const EARTHLY_BRANCHES: readonly ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
export declare const ZODIACS: Readonly<Record<Locale, readonly string[]>>;
export declare const SOLAR_TERM_NAMES: Readonly<Record<Locale, readonly string[]>>;
export declare const WEEKDAY_NAMES: readonly ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
export declare const LUNAR_MONTH_NAMES: Readonly<Record<Locale, readonly string[]>>;
export declare const LUNAR_DAY_NAMES: readonly ["初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十", "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十", "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"];
export declare function getCycleIndices(lunarYear: number): {
  stemIndex: number;
  branchIndex: number;
};
export declare function getStemBranch(lunarYear: number): string;
export declare function getZodiac(lunarYear: number, locale?: Locale): string;
export declare function getSolarTermName(index: SolarTermIndex, locale?: Locale): string;
export declare function getWeekdayName(weekday: Weekday): string;
export declare function getLunarMonthName(month: number, locale?: Locale): string;
export declare function formatLunarDate(lunar: LunarDate, locale?: Locale): string;
/** Built-in TCCD v1 calendar binary data (1901-2100, 1930 bytes). */
export declare const CALENDAR_DATA: Uint8Array;
/**
 * Zero-dependency universal reader for TCCD v1 compact binary calendar data.
 * Works identically in browsers, Node.js, Deno, Bun, and edge runtimes.
 */
export declare class CalendarDatabase {
  readonly range: CalendarRange;
  readonly crc32: number;
  readonly metadata: string;
  private readonly bytes;
  private readonly startYear;
  private readonly endYear;
  private readonly yearCount;
  private readonly preStartLunar;
  private readonly solarTermBaseDays;
  private readonly lunarTableOffset;
  private readonly solarTableOffset;
  private readonly minUtcMs;
  private readonly maxUtcMs;
  private constructor();
  private static defaultInstance;
  /**
   * Open the built-in TCCD v1 calendar database embedded in this SDK (1901-2100).
   */
  static default(): CalendarDatabase;
  /**
   * Create a CalendarDatabase from raw TCCD v1 bytes (Uint8Array or ArrayBuffer).
   */
  static fromBytes(input: Uint8Array | ArrayBuffer): CalendarDatabase;
  /**
   * Fetch and load a TCCD v1 binary file from a URL (browser or Node 18+).
   */
  static load(url: string | URL, init?: RequestInit): Promise<CalendarDatabase>;
  private getLunarEntry;
  private resolveLunarWithinYear;
  private getSolarTermDayOfMonth;
  private getSolarTermForDate;
  /**
   * Look up complete calendar information for a Gregorian date `(year, month, day)`.
   */
  fromGregorian(year: number, month: number, day: number): CalendarDate;
  /**
   * Look up calendar information from a JavaScript `Date` instance.
   * Uses local date components by default; pass `useUtc = true` for UTC components.
   */
  fromDate(date: Date, useUtc?: boolean): CalendarDate;
  /**
   * Reverse-lookup a Gregorian date and full calendar info from a lunar date.
   */
  fromLunar(year: number, month: number, day: number, isLeapMonth?: boolean): CalendarDate;
  /**
   * Get the Gregorian date of a specific solar term (`0..23`) in a Gregorian year.
   */
  getSolarTermDate(year: number, term: SolarTermIndex): GregorianDate;
  /**
   * Get all 24 solar terms (`0..23`) and their Gregorian dates for a given year.
   */
  getSolarTerms(year: number): SolarTermDate[];
  /**
   * Get structural summary for a lunar year (`startYear .. endYear`).
   */
  getLunarYearInfo(lunarYear: number): LunarYearInfo;
}