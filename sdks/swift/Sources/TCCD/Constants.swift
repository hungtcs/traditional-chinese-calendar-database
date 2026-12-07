public enum Locale: String, Sendable {
    case zhHant = "zh-Hant"
    case zhHans = "zh-Hans"
}

public enum Constants {
    public static let heavenlyStems: [String] = [
        "甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸",
    ]
    public static let earthlyBranches: [String] = [
        "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
    ]
    public static let weekdayNames: [String] = [
        "星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六",
    ]
    public static let lunarDayNames: [String] = [
        "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
        "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
        "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
    ]

    private static let zodiacsHant: [String] = [
        "鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬",
    ]
    private static let zodiacsHans: [String] = [
        "鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪",
    ]

    private static let lunarMonthsHant: [String] = [
        "正月", "二月", "三月", "四月", "五月", "六月",
        "七月", "八月", "九月", "十月", "冬月", "臘月",
    ]
    private static let lunarMonthsHans: [String] = [
        "正月", "二月", "三月", "四月", "五月", "六月",
        "七月", "八月", "九月", "十月", "冬月", "腊月",
    ]

    private static let solarTermsHant: [String] = [
        "小寒", "大寒", "立春", "雨水", "驚蟄", "春分",
        "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
        "小暑", "大暑", "立秋", "處暑", "白露", "秋分",
        "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
    ]
    private static let solarTermsHans: [String] = [
        "小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
        "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
        "小暑", "大暑", "立秋", "处暑", "白露", "秋分",
        "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
    ]

    public static func cycleIndices(lunarYear: Int) -> (stem: Int, branch: Int) {
        let s = ((lunarYear - 4) % 10 + 10) % 10
        let b = ((lunarYear - 4) % 12 + 12) % 12
        return (s, b)
    }

    public static func stemBranch(lunarYear: Int) -> String {
        let (s, b) = cycleIndices(lunarYear: lunarYear)
        return heavenlyStems[s] + earthlyBranches[b]
    }

    public static func zodiac(lunarYear: Int, locale: Locale = .zhHant) -> String {
        let (_, b) = cycleIndices(lunarYear: lunarYear)
        return locale == .zhHans ? zodiacsHans[b] : zodiacsHant[b]
    }

    public static func lunarMonthName(_ month: Int, locale: Locale = .zhHant) -> String {
        return locale == .zhHans ? lunarMonthsHans[month - 1] : lunarMonthsHant[month - 1]
    }

    public static func solarTermName(_ index: Int, locale: Locale = .zhHant) -> String {
        return locale == .zhHans ? solarTermsHans[index] : solarTermsHant[index]
    }
}
