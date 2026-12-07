export const SCHEMA_VERSION = 1 as const;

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

export const ZODIACS = [
  "鼠",
  "牛",
  "虎",
  "兔",
  "龍",
  "蛇",
  "馬",
  "羊",
  "猴",
  "雞",
  "狗",
  "豬",
] as const;

/**
 * 24 Solar Terms in chronological order within a Gregorian year (starting from 小寒 in early January).
 * Matches Hong Kong Observatory Traditional Chinese naming.
 */
export const SOLAR_TERMS = [
  "小寒", // 0
  "大寒", // 1
  "立春", // 2
  "雨水", // 3
  "驚蟄", // 4
  "春分", // 5
  "清明", // 6
  "穀雨", // 7
  "立夏", // 8
  "小滿", // 9
  "芒種", // 10
  "夏至", // 11
  "小暑", // 12
  "大暑", // 13
  "立秋", // 14
  "處暑", // 15
  "白露", // 16
  "秋分", // 17
  "寒露", // 18
  "霜降", // 19
  "立冬", // 20
  "小雪", // 21
  "大雪", // 22
  "冬至", // 23
] as const;

export const WEEKDAY_NAMES = [
  "星期日", // 0
  "星期一", // 1
  "星期二", // 2
  "星期三", // 3
  "星期四", // 4
  "星期五", // 5
  "星期六", // 6
] as const;

export const LUNAR_MONTH_NAMES = [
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
  "十一月",
  "十二月",
] as const;

export const LUNAR_DAY_NAMES = [
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
] as const;

export const SOLAR_TERM_INDEX_MAP: ReadonlyMap<string, number> = new Map(
  SOLAR_TERMS.map((name, index) => [name, index]),
);

export const WEEKDAY_INDEX_MAP: ReadonlyMap<string, number> = new Map(
  WEEKDAY_NAMES.map((name, index) => [name, index]),
);

export const LUNAR_MONTH_NUMBER_MAP: ReadonlyMap<string, number> = new Map(
  LUNAR_MONTH_NAMES.map((name, index) => [name, index + 1]),
);

export const LUNAR_DAY_NUMBER_MAP: ReadonlyMap<string, number> = new Map(
  LUNAR_DAY_NAMES.map((name, index) => [name, index + 1]),
);

/**
 * Compute sexagenary cycle (干支) and zodiac (生肖) for a lunar year.
 * Reference: 1984 is 甲子-肖鼠 ((1984 - 4) % 60 === 0).
 */
export function getLunarYearCycle(lunarYear: number): {
  stemBranch: string;
  zodiac: string;
} {
  const stemIndex = (((lunarYear - 4) % 10) + 10) % 10;
  const branchIndex = (((lunarYear - 4) % 12) + 12) % 12;
  const stem = HEAVENLY_STEMS[stemIndex]!;
  const branch = EARTHLY_BRANCHES[branchIndex]!;
  const zodiac = ZODIACS[branchIndex]!;
  return {
    stemBranch: `${stem}${branch}`,
    zodiac,
  };
}
