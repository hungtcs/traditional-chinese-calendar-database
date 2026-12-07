import type { Locale, LunarDate, SolarTermIndex, Weekday } from "./types.js";

export const HEAVENLY_STEMS = [
  "甲",
  "乙",
  "丙",
  "丁",
  "戊",
  "己",
  "庚",
  "辛",
  "壬",
  "癸",
] as const;

export const EARTHLY_BRANCHES = [
  "子",
  "丑",
  "寅",
  "卯",
  "辰",
  "巳",
  "午",
  "未",
  "申",
  "酉",
  "戌",
  "亥",
] as const;

export const ZODIACS: Readonly<Record<Locale, readonly string[]>> = {
  "zh-Hant": ["鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"],
  "zh-Hans": ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"],
};

export const SOLAR_TERM_NAMES: Readonly<Record<Locale, readonly string[]>> = {
  "zh-Hant": [
    "小寒", "大寒", "立春", "雨水", "驚蟄", "春分",
    "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
    "小暑", "大暑", "立秋", "處暑", "白露", "秋分",
    "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
  ],
  "zh-Hans": [
    "小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
    "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
    "小暑", "大暑", "立秋", "处暑", "白露", "秋分",
    "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
  ],
};

export const WEEKDAY_NAMES = [
  "星期日",
  "星期一",
  "星期二",
  "星期三",
  "星期四",
  "星期五",
  "星期六",
] as const;

export const LUNAR_MONTH_NAMES: Readonly<Record<Locale, readonly string[]>> = {
  "zh-Hant": [
    "正月",
    "二月",
    "三月",
    "四月",
    "五月",
    "六月",
    "七月",
    "八月",
    "九月",
    "十月",
    "冬月",
    "臘月",
  ],
  "zh-Hans": [
    "正月",
    "二月",
    "三月",
    "四月",
    "五月",
    "六月",
    "七月",
    "八月",
    "九月",
    "十月",
    "冬月",
    "腊月",
  ],
};

export const LUNAR_DAY_NAMES = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
] as const;

export function getCycleIndices(lunarYear: number): {
  stemIndex: number;
  branchIndex: number;
} {
  return {
    stemIndex: (((lunarYear - 4) % 10) + 10) % 10,
    branchIndex: (((lunarYear - 4) % 12) + 12) % 12,
  };
}

export function getStemBranch(lunarYear: number): string {
  const { stemIndex, branchIndex } = getCycleIndices(lunarYear);
  return `${HEAVENLY_STEMS[stemIndex]!}${EARTHLY_BRANCHES[branchIndex]!}`;
}

export function getZodiac(lunarYear: number, locale: Locale = "zh-Hant"): string {
  const { branchIndex } = getCycleIndices(lunarYear);
  return ZODIACS[locale][branchIndex]!;
}

export function getSolarTermName(
  index: SolarTermIndex,
  locale: Locale = "zh-Hant",
): string {
  return SOLAR_TERM_NAMES[locale][index]!;
}

export function getWeekdayName(weekday: Weekday): string {
  return WEEKDAY_NAMES[weekday]!;
}

export function getLunarMonthName(
  month: number,
  locale: Locale = "zh-Hant",
): string {
  return LUNAR_MONTH_NAMES[locale][month - 1]!;
}

export function formatLunarDate(
  lunar: LunarDate,
  locale: Locale = "zh-Hant",
): string {
  const leapPrefix = lunar.isLeapMonth
    ? locale === "zh-Hant"
      ? "閏"
      : "闰"
    : "";
  const monthName = getLunarMonthName(lunar.month, locale);
  const dayName = LUNAR_DAY_NAMES[lunar.day - 1]!;
  return `${getStemBranch(lunar.year)}年${leapPrefix}${monthName}${dayName}`;
}
