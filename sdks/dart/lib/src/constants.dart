enum TccdLocale { zhHant, zhHans }

const List<String> heavenlyStems = [
  '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸',
];

const List<String> earthlyBranches = [
  '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥',
];

const List<String> weekdayNames = [
  '星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六',
];

const List<String> lunarDayNames = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

const List<String> _zodiacsHant = [
  '鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬',
];
const List<String> _zodiacsHans = [
  '鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪',
];

const List<String> _lunarMonthsHant = [
  '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '冬月', '臘月',
];
const List<String> _lunarMonthsHans = [
  '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '冬月', '腊月',
];

const List<String> _solarTermsHant = [
  '小寒', '大寒', '立春', '雨水', '驚蟄', '春分',
  '清明', '穀雨', '立夏', '小滿', '芒種', '夏至',
  '小暑', '大暑', '立秋', '處暑', '白露', '秋分',
  '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
];
const List<String> _solarTermsHans = [
  '小寒', '大寒', '立春', '雨水', '惊蛰', '春分',
  '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分',
  '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
];

(int stem, int branch) cycleIndices(int lunarYear) {
  final stem = ((lunarYear - 4) % 10 + 10) % 10;
  final branch = ((lunarYear - 4) % 12 + 12) % 12;
  return (stem, branch);
}

String stemBranch(int lunarYear) {
  final (s, b) = cycleIndices(lunarYear);
  return '${heavenlyStems[s]}${earthlyBranches[b]}';
}

String zodiacName(int lunarYear, [TccdLocale locale = TccdLocale.zhHant]) {
  final (_, b) = cycleIndices(lunarYear);
  return locale == TccdLocale.zhHans ? _zodiacsHans[b] : _zodiacsHant[b];
}

String lunarMonthName(int month, [TccdLocale locale = TccdLocale.zhHant]) {
  return locale == TccdLocale.zhHans
      ? _lunarMonthsHans[month - 1]
      : _lunarMonthsHant[month - 1];
}

String solarTermName(int index, [TccdLocale locale = TccdLocale.zhHant]) {
  return locale == TccdLocale.zhHans
      ? _solarTermsHans[index]
      : _solarTermsHant[index];
}
