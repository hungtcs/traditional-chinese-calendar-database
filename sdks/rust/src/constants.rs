#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Locale {
    ZhHant,
    ZhHans,
}

pub const HEAVENLY_STEMS: [&str; 10] = [
    "甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸",
];

pub const EARTHLY_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

pub const WEEKDAY_NAMES: [&str; 7] = [
    "星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六",
];

pub const LUNAR_DAY_NAMES: [&str; 30] = [
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

const ZODIACS_HANT: [&str; 12] = [
    "鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬",
];
const ZODIACS_HANS: [&str; 12] = [
    "鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪",
];

const LUNAR_MONTHS_HANT: [&str; 12] = [
    "正月", "二月", "三月", "四月", "五月", "六月",
    "七月", "八月", "九月", "十月", "冬月", "臘月",
];
const LUNAR_MONTHS_HANS: [&str; 12] = [
    "正月", "二月", "三月", "四月", "五月", "六月",
    "七月", "八月", "九月", "十月", "冬月", "腊月",
];

const SOLAR_TERMS_HANT: [&str; 24] = [
    "小寒", "大寒", "立春", "雨水", "驚蟄", "春分",
    "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
    "小暑", "大暑", "立秋", "處暑", "白露", "秋分",
    "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
];
const SOLAR_TERMS_HANS: [&str; 24] = [
    "小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
    "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
    "小暑", "大暑", "立秋", "处暑", "白露", "秋分",
    "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
];

#[inline]
pub fn cycle_indices(lunar_year: i16) -> (u8, u8) {
    let s = (i32::from(lunar_year) - 4).rem_euclid(10) as u8;
    let b = (i32::from(lunar_year) - 4).rem_euclid(12) as u8;
    (s, b)
}

#[inline]
pub fn zodiac_name(lunar_year: i16, locale: Locale) -> &'static str {
    let (_, b) = cycle_indices(lunar_year);
    match locale {
        Locale::ZhHant => ZODIACS_HANT[b as usize],
        Locale::ZhHans => ZODIACS_HANS[b as usize],
    }
}

#[inline]
pub fn lunar_month_name(month: u8, locale: Locale) -> Option<&'static str> {
    if !(1..=12).contains(&month) {
        return None;
    }
    let idx = (month - 1) as usize;
    Some(match locale {
        Locale::ZhHant => LUNAR_MONTHS_HANT[idx],
        Locale::ZhHans => LUNAR_MONTHS_HANS[idx],
    })
}

#[inline]
pub fn solar_term_name(index: u8, locale: Locale) -> Option<&'static str> {
    if index >= 24 {
        return None;
    }
    let idx = index as usize;
    Some(match locale {
        Locale::ZhHant => SOLAR_TERMS_HANT[idx],
        Locale::ZhHans => SOLAR_TERMS_HANS[idx],
    })
}
