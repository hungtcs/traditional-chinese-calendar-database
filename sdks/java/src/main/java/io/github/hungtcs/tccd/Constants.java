package io.github.hungtcs.tccd;

public final class Constants {
  public enum Locale {
    ZH_HANT,
    ZH_HANS
  }

  public static final String[] HEAVENLY_STEMS = {
      "甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"
  };

  public static final String[] EARTHLY_BRANCHES = {
      "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"
  };

  public static final String[] WEEKDAY_NAMES = {
      "星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"
  };

  public static final String[] LUNAR_DAY_NAMES = {
      "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
      "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
      "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
  };

  private static final String[] ZODIACS_HANT = {
      "鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"
  };
  private static final String[] ZODIACS_HANS = {
      "鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"
  };

  private static final String[] LUNAR_MONTHS_HANT = {
      "正月", "二月", "三月", "四月", "五月", "六月",
      "七月", "八月", "九月", "十月", "冬月", "臘月"
  };
  private static final String[] LUNAR_MONTHS_HANS = {
      "正月", "二月", "三月", "四月", "五月", "六月",
      "七月", "八月", "九月", "十月", "冬月", "腊月"
  };

  private static final String[] SOLAR_TERMS_HANT = {
      "小寒", "大寒", "立春", "雨水", "驚蟄", "春分",
      "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
      "小暑", "大暑", "立秋", "處暑", "白露", "秋分",
      "寒露", "霜降", "立冬", "小雪", "大雪", "冬至"
  };
  private static final String[] SOLAR_TERMS_HANS = {
      "小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
      "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
      "小暑", "大暑", "立秋", "处暑", "白露", "秋分",
      "寒露", "霜降", "立冬", "小雪", "大雪", "冬至"
  };

  private Constants() {}

  public static int stemIndex(int lunarYear) {
    return Math.floorMod(lunarYear - 4, 10);
  }

  public static int branchIndex(int lunarYear) {
    return Math.floorMod(lunarYear - 4, 12);
  }

  public static String stemBranch(int lunarYear) {
    return HEAVENLY_STEMS[stemIndex(lunarYear)] + EARTHLY_BRANCHES[branchIndex(lunarYear)];
  }

  public static String zodiac(int lunarYear, Locale locale) {
    int b = branchIndex(lunarYear);
    return locale == Locale.ZH_HANS ? ZODIACS_HANS[b] : ZODIACS_HANT[b];
  }

  public static String lunarMonthName(int month, Locale locale) {
    return locale == Locale.ZH_HANS ? LUNAR_MONTHS_HANS[month - 1] : LUNAR_MONTHS_HANT[month - 1];
  }

  public static String solarTermName(int index, Locale locale) {
    return locale == Locale.ZH_HANS ? SOLAR_TERMS_HANS[index] : SOLAR_TERMS_HANT[index];
  }
}
