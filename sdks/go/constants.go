package tccd

import "fmt"

type Locale string

const (
	LocaleZhHant Locale = "zh-Hant"
	LocaleZhHans Locale = "zh-Hans"
)

var HeavenlyStems = [10]string{
	"甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸",
}

var EarthlyBranches = [12]string{
	"子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
}

var WeekdayNames = [7]string{
	"星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六",
}

var LunarDayNames = [30]string{
	"初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
	"十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
	"廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
}

var zodiacsHant = [12]string{"鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"}
var zodiacsHans = [12]string{"鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"}

var lunarMonthsHant = [12]string{"正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "臘月"}
var lunarMonthsHans = [12]string{"正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"}

var solarTermsHant = [24]string{
	"小寒", "大寒", "立春", "雨水", "驚蟄", "春分",
	"清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
	"小暑", "大暑", "立秋", "處暑", "白露", "秋分",
	"寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
}
var solarTermsHans = [24]string{
	"小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
	"清明", "谷雨", "立夏", "小满", "芒种", "夏至",
	"小暑", "大暑", "立秋", "处暑", "白露", "秋分",
	"寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
}

func CycleIndices(lunarYear int) (stem, branch int) {
	stem = ((lunarYear-4)%10 + 10) % 10
	branch = ((lunarYear-4)%12 + 12) % 12
	return stem, branch
}

func StemBranch(lunarYear int) string {
	s, b := CycleIndices(lunarYear)
	return HeavenlyStems[s] + EarthlyBranches[b]
}

func Zodiac(lunarYear int, locale Locale) string {
	_, b := CycleIndices(lunarYear)
	if locale == LocaleZhHans {
		return zodiacsHans[b]
	}
	return zodiacsHant[b]
}

func LunarMonthName(month int, locale Locale) string {
	if locale == LocaleZhHans {
		return lunarMonthsHans[month-1]
	}
	return lunarMonthsHant[month-1]
}

func SolarTermName(index int, locale Locale) string {
	if locale == LocaleZhHans {
		return solarTermsHans[index]
	}
	return solarTermsHant[index]
}

func (l LunarDate) Format(locale Locale) string {
	leap := ""
	if l.IsLeapMonth {
		if locale == LocaleZhHans {
			leap = "闰"
		} else {
			leap = "閏"
		}
	}
	return fmt.Sprintf("%s年%s%s%s", StemBranch(l.Year), leap, LunarMonthName(l.Month, locale), LunarDayNames[l.Day-1])
}
