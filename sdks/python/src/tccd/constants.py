from __future__ import annotations

from typing import Literal

Locale = Literal["zh-Hant", "zh-Hans"]

HEAVENLY_STEMS: tuple[str, ...] = (
    "甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸",
)

EARTHLY_BRANCHES: tuple[str, ...] = (
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
)

ZODIACS: dict[Locale, tuple[str, ...]] = {
    "zh-Hant": ("鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"),
    "zh-Hans": ("鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"),
}

SOLAR_TERM_NAMES: dict[Locale, tuple[str, ...]] = {
    "zh-Hant": (
        "小寒", "大寒", "立春", "雨水", "驚蟄", "春分",
        "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
        "小暑", "大暑", "立秋", "處暑", "白露", "秋分",
        "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
    ),
    "zh-Hans": (
        "小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
        "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
        "小暑", "大暑", "立秋", "处暑", "白露", "秋分",
        "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
    ),
}

WEEKDAY_NAMES: tuple[str, ...] = (
    "星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六",
)

LUNAR_MONTH_NAMES: dict[Locale, tuple[str, ...]] = {
    "zh-Hant": (
        "正月", "二月", "三月", "四月", "五月", "六月",
        "七月", "八月", "九月", "十月", "冬月", "臘月",
    ),
    "zh-Hans": (
        "正月", "二月", "三月", "四月", "五月", "六月",
        "七月", "八月", "九月", "十月", "冬月", "腊月",
    ),
}

LUNAR_DAY_NAMES: tuple[str, ...] = (
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
)


def get_cycle_indices(lunar_year: int) -> tuple[int, int]:
    return (lunar_year - 4) % 10, (lunar_year - 4) % 12


def get_stem_branch(lunar_year: int) -> str:
    stem, branch = get_cycle_indices(lunar_year)
    return f"{HEAVENLY_STEMS[stem]}{EARTHLY_BRANCHES[branch]}"


def get_zodiac(lunar_year: int, locale: Locale = "zh-Hant") -> str:
    _, branch = get_cycle_indices(lunar_year)
    return ZODIACS[locale][branch]


def get_lunar_month_name(month: int, locale: Locale = "zh-Hant") -> str:
    return LUNAR_MONTH_NAMES[locale][month - 1]


def get_solar_term_name(index: int, locale: Locale = "zh-Hant") -> str:
    return SOLAR_TERM_NAMES[locale][index]


def get_weekday_name(weekday: int) -> str:
    return WEEKDAY_NAMES[weekday]
