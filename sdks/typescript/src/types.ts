export type Locale = "zh-Hant" | "zh-Hans";

/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** 0 = 小寒, 1 = 大寒, ..., 23 = 冬至. */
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
