import 'dart:convert';
import 'dart:typed_data';

import 'constants.dart';
import 'data.dart';

class GregorianDate {
  final int year;
  final int month;
  final int day;

  const GregorianDate(this.year, this.month, this.day);

  String get iso =>
      '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';

  @override
  bool operator ==(Object other) =>
      other is GregorianDate &&
      other.year == year &&
      other.month == month &&
      other.day == day;

  @override
  int get hashCode => Object.hash(year, month, day);
}

class LunarDate {
  final int year;
  final int month;
  final int day;
  final bool isLeapMonth;

  const LunarDate(this.year, this.month, this.day, [this.isLeapMonth = false]);

  String format([TccdLocale locale = TccdLocale.zhHant]) {
    final leap = isLeapMonth ? (locale == TccdLocale.zhHans ? '闰' : '閏') : '';
    return '${stemBranch(year)}年$leap${lunarMonthName(month, locale)}${lunarDayNames[day - 1]}';
  }

  @override
  bool operator ==(Object other) =>
      other is LunarDate &&
      other.year == year &&
      other.month == month &&
      other.day == day &&
      other.isLeapMonth == isLeapMonth;

  @override
  int get hashCode => Object.hash(year, month, day, isLeapMonth);
}

class CalendarDate {
  final GregorianDate gregorian;
  final int weekday; // 0 = Sunday .. 6 = Saturday
  final LunarDate lunar;
  final int stemIndex;
  final int branchIndex;
  final int? solarTerm;

  const CalendarDate({
    required this.gregorian,
    required this.weekday,
    required this.lunar,
    required this.stemIndex,
    required this.branchIndex,
    required this.solarTerm,
  });
}

class LunarYearInfo {
  final int lunarYear;
  final GregorianDate springFestival;
  final int? leapMonth;
  final List<int> monthDays;
  final int totalDays;
  final int stemIndex;
  final int branchIndex;

  const LunarYearInfo({
    required this.lunarYear,
    required this.springFestival,
    required this.leapMonth,
    required this.monthDays,
    required this.totalDays,
    required this.stemIndex,
    required this.branchIndex,
  });
}

int tccdCrc32(Uint8List data, [int? length]) {
  final len = length ?? data.length;
  var crc = 0xffffffff;
  for (var i = 0; i < len; i++) {
    crc ^= data[i];
    for (var b = 0; b < 8; b++) {
      final mask = (crc & 1) != 0 ? 0xffffffff : 0;
      crc = ((crc >>> 1) ^ (0xedb88320 & mask)) & 0xffffffff;
    }
  }
  return (~crc) & 0xffffffff;
}

class CalendarDatabase {
  static const int _flagHasMetadata = 0x01;
  static const int _headerSize = 36;
  static const int _footerSize = 4;
  static const int _lunarEntrySize = 3;
  static const int _solarTermEntrySize = 6;

  final int startYear;
  final int endYear;
  final int yearCount;
  final int crc32;
  final String metadata;

  final Uint8List _bytes;
  final int _preMonth;
  final bool _preIsLeap;
  final int _preDay;
  final int _preMonthLen;
  final int _preNextMonthLen;
  final Uint8List _solarBaseDays;
  final int _solarOffset;
  final int _minEpochDay;
  final int _maxEpochDay;

  CalendarDatabase._({
    required Uint8List bytes,
    required this.startYear,
    required this.yearCount,
    required this.crc32,
    required this.metadata,
    required int preMonth,
    required bool preIsLeap,
    required int preDay,
    required int preMonthLen,
    required int preNextMonthLen,
    required Uint8List solarBaseDays,
  })  : _bytes = bytes,
        endYear = startYear + yearCount - 1,
        _preMonth = preMonth,
        _preIsLeap = preIsLeap,
        _preDay = preDay,
        _preMonthLen = preMonthLen,
        _preNextMonthLen = preNextMonthLen,
        _solarBaseDays = solarBaseDays,
        _solarOffset = _headerSize + yearCount * _lunarEntrySize,
        _minEpochDay = _daysFromCivil(startYear, 1, 1),
        _maxEpochDay = _daysFromCivil(startYear + yearCount - 1, 12, 31);

  static CalendarDatabase? _defaultInstance;

  /// Open the built-in TCCD v1 calendar database embedded in this package (1901-2100).
  static CalendarDatabase openDefault() =>
      _defaultInstance ??= CalendarDatabase.fromBytes(defaultCalendarData);

  factory CalendarDatabase.fromBytes(Uint8List raw) {
    if (raw.length < _headerSize + _footerSize) {
      throw FormatException('Buffer too short (${raw.length} bytes)');
    }
    if (raw[0] != 0x54 ||
        raw[1] != 0x43 ||
        raw[2] != 0x43 ||
        raw[3] != 0x44) {
      throw const FormatException('Invalid magic bytes');
    }
    if (raw[4] != 1) {
      throw FormatException('Unsupported version ${raw[4]}');
    }
    final flags = raw[5];
    if ((flags & ~_flagHasMetadata) != 0) {
      throw FormatException('Unsupported flags $flags');
    }

    final view = ByteData.sublistView(raw);
    final startYear = view.getUint16(6, Endian.little);
    final yearCount = view.getUint16(8, Endian.little);
    if (yearCount < 1) {
      throw const FormatException('Invalid yearCount');
    }

    final metaOffset =
        _headerSize + yearCount * (_lunarEntrySize + _solarTermEntrySize);
    var metadata = '';
    var expectedSize = metaOffset + _footerSize;
    if ((flags & _flagHasMetadata) != 0) {
      if (raw.length < metaOffset + 2 + _footerSize) {
        throw const FormatException('Buffer too short for metadata header');
      }
      final metaLen = view.getUint16(metaOffset, Endian.little);
      expectedSize = metaOffset + 2 + metaLen + _footerSize;
      if (raw.length != expectedSize) {
        throw FormatException('Invalid file size ${raw.length}, expected $expectedSize');
      }
      metadata = utf8.decode(
        Uint8List.sublistView(raw, metaOffset + 2, metaOffset + 2 + metaLen),
      );
    } else if (raw.length != expectedSize) {
      throw FormatException('Invalid file size ${raw.length}, expected $expectedSize');
    }

    final payloadLen = raw.length - _footerSize;
    final storedCrc = view.getUint32(payloadLen, Endian.little);
    final computedCrc = tccdCrc32(raw, payloadLen);
    if (storedCrc != computedCrc) {
      throw FormatException(
        'CRC-32 mismatch: stored 0x${storedCrc.toRadixString(16)}, computed 0x${computedCrc.toRadixString(16)}',
      );
    }

    final preRaw = view.getUint16(10, Endian.little);
    final copy = Uint8List.fromList(raw);
    return CalendarDatabase._(
      bytes: copy,
      startYear: startYear,
      yearCount: yearCount,
      crc32: storedCrc,
      metadata: metadata,
      preMonth: preRaw & 0x0f,
      preIsLeap: ((preRaw >> 4) & 1) == 1,
      preDay: (preRaw >> 5) & 0x1f,
      preMonthLen: ((preRaw >> 10) & 1) == 1 ? 30 : 29,
      preNextMonthLen: ((preRaw >> 11) & 1) == 1 ? 30 : 29,
      solarBaseDays: Uint8List.sublistView(copy, 12, 36),
    );
  }

  static bool _isGregorianLeap(int y) =>
      (y % 4 == 0) && (y % 100 != 0 || y % 400 == 0);

  static int _daysInGregorianMonth(int y, int m) {
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (m < 1 || m > 12) return 0;
    if (m == 2 && _isGregorianLeap(y)) return 29;
    return days[m - 1];
  }

  static int _daysFromCivil(int y, int m, int d) {
    final yr = y - (m <= 2 ? 1 : 0);
    final era = (yr >= 0 ? yr : yr - 399) ~/ 400;
    final yoe = yr - era * 400;
    final mp = m + (m > 2 ? -3 : 9);
    final doy = (153 * mp + 2) ~/ 5 + d - 1;
    final doe = yoe * 365 + yoe ~/ 4 - yoe ~/ 100 + doy;
    return era * 146097 + doe - 719468;
  }

  static GregorianDate _civilFromDays(int z) {
    final zz = z + 719468;
    final era = (zz >= 0 ? zz : zz - 146096) ~/ 146097;
    final doe = zz - era * 146097;
    final yoe = (doe - doe ~/ 1460 + doe ~/ 36524 - doe ~/ 146096) ~/ 365;
    var y = yoe + era * 400;
    final doy = doe - (365 * yoe + yoe ~/ 4 - yoe ~/ 100);
    final mp = (5 * doy + 2) ~/ 153;
    final d = doy - (153 * mp + 2) ~/ 5 + 1;
    final m = mp + (mp < 10 ? 3 : -9);
    if (m <= 2) y += 1;
    return GregorianDate(y, m, d);
  }

  (int leapMonth, int monthMask, int sfEpochDay) _readLunarEntry(int year) {
    final idx = year - startYear;
    if (idx < 0 || idx >= yearCount) {
      throw RangeError('Year $year out of range [$startYear..$endYear]');
    }
    final off = _headerSize + idx * _lunarEntrySize;
    final raw24 = _bytes[off] | (_bytes[off + 1] << 8) | (_bytes[off + 2] << 16);
    final leapMonth = raw24 & 0x0f;
    final monthMask = (raw24 >> 4) & 0x1fff;
    final sfOffset = (raw24 >> 17) & 0x1f;
    final sfEpochDay = _daysFromCivil(year, 1, 21) + sfOffset;
    return (leapMonth, monthMask, sfEpochDay);
  }

  static LunarDate _resolveLunarInYear(
      int lunarYear, int leapMonth, int monthMask, int offset) {
    var remaining = offset;
    var k = 0;
    for (var m = 1; m <= 12; m++) {
      final regDays = ((monthMask >> k) & 1) == 1 ? 30 : 29;
      k++;
      if (remaining < regDays) {
        return LunarDate(lunarYear, m, remaining + 1, false);
      }
      remaining -= regDays;
      if (leapMonth == m) {
        final leapDays = ((monthMask >> k) & 1) == 1 ? 30 : 29;
        k++;
        if (remaining < leapDays) {
          return LunarDate(lunarYear, m, remaining + 1, true);
        }
        remaining -= leapDays;
      }
    }
    throw RangeError('Offset $offset exceeds lunar year $lunarYear');
  }

  int _solarTermDom(int year, int termIndex) {
    final idx = year - startYear;
    final base = _solarOffset + idx * _solarTermEntrySize;
    final b = _bytes[base + (termIndex >> 2)];
    final delta = (b >> ((termIndex & 3) * 2)) & 0x03;
    return _solarBaseDays[termIndex] + delta;
  }

  int? _solarTermForDate(int year, int month, int day) {
    final t0 = (month - 1) * 2;
    if (_solarTermDom(year, t0) == day) return t0;
    final t1 = t0 + 1;
    if (_solarTermDom(year, t1) == day) return t1;
    return null;
  }

  CalendarDate fromGregorian(int year, int month, int day) {
    if (year < startYear || year > endYear) {
      throw RangeError('Year $year out of range [$startYear..$endYear]');
    }
    final maxDom = _daysInGregorianMonth(year, month);
    if (maxDom == 0 || day < 1 || day > maxDom) {
      throw ArgumentError('Invalid Gregorian date $year-$month-$day');
    }

    final epochDay = _daysFromCivil(year, month, day);
    final (leapMonth, monthMask, sfEpochDay) = _readLunarEntry(year);

    final LunarDate lunar;
    if (epochDay >= sfEpochDay) {
      lunar = _resolveLunarInYear(year, leapMonth, monthMask, epochDay - sfEpochDay);
    } else if (year == startYear) {
      final daysSinceJan1 = epochDay - _minEpochDay;
      final remainingFirst = _preMonthLen - _preDay + 1;
      if (daysSinceJan1 < remainingFirst) {
        lunar = LunarDate(year - 1, _preMonth, _preDay + daysSinceJan1, _preIsLeap);
      } else {
        lunar = LunarDate(year - 1, 12, daysSinceJan1 - remainingFirst + 1, false);
      }
    } else {
      final (pLeap, pMask, pSf) = _readLunarEntry(year - 1);
      lunar = _resolveLunarInYear(year - 1, pLeap, pMask, epochDay - pSf);
    }

    final (stem, branch) = cycleIndices(lunar.year);
    final weekday = ((epochDay + 4) % 7 + 7) % 7;

    return CalendarDate(
      gregorian: GregorianDate(year, month, day),
      weekday: weekday,
      lunar: lunar,
      stemIndex: stem,
      branchIndex: branch,
      solarTerm: _solarTermForDate(year, month, day),
    );
  }

  CalendarDate fromLunar(int year, int month, int day, [bool isLeapMonth = false]) {
    if (month < 1 || month > 12 || day < 1 || day > 30) {
      throw ArgumentError('Invalid lunar date');
    }

    final int epochDay;
    if (year == startYear - 1) {
      final remainingFirst = _preMonthLen - _preDay + 1;
      if (month == _preMonth && isLeapMonth == _preIsLeap) {
        if (day < _preDay || day > _preMonthLen) {
          throw RangeError('Lunar date outside dataset range');
        }
        epochDay = _minEpochDay + (day - _preDay);
      } else if (month == 12 && !isLeapMonth && (_preMonth != 12 || _preIsLeap)) {
        if (day > _preNextMonthLen) {
          throw ArgumentError('Invalid lunar day');
        }
        epochDay = _minEpochDay + remainingFirst + day - 1;
      } else {
        throw RangeError('Lunar date outside dataset range');
      }
    } else if (year >= startYear && year <= endYear) {
      final (leapMonth, monthMask, sfEpochDay) = _readLunarEntry(year);
      if (isLeapMonth && leapMonth != month) {
        throw ArgumentError('Lunar year $year has no leap month $month');
      }
      var offset = 0;
      var k = 0;
      var found = false;
      for (var m = 1; m <= 12; m++) {
        final regDays = ((monthMask >> k) & 1) == 1 ? 30 : 29;
        k++;
        if (m == month && !isLeapMonth) {
          if (day > regDays) throw ArgumentError('Month has $regDays days');
          offset += day - 1;
          found = true;
          break;
        }
        offset += regDays;
        if (leapMonth == m) {
          final leapDays = ((monthMask >> k) & 1) == 1 ? 30 : 29;
          k++;
          if (m == month && isLeapMonth) {
            if (day > leapDays) throw ArgumentError('Leap month has $leapDays days');
            offset += day - 1;
            found = true;
            break;
          }
          offset += leapDays;
        }
      }
      if (!found) throw ArgumentError('Invalid lunar date');
      epochDay = sfEpochDay + offset;
    } else {
      throw RangeError('Lunar year $year out of range');
    }

    if (epochDay < _minEpochDay || epochDay > _maxEpochDay) {
      throw RangeError('Resolved date outside dataset range');
    }

    final g = _civilFromDays(epochDay);
    return fromGregorian(g.year, g.month, g.day);
  }

  GregorianDate solarTermDate(int year, int termIndex) {
    if (year < startYear || year > endYear) {
      throw RangeError('Year $year out of range');
    }
    if (termIndex < 0 || termIndex > 23) {
      throw ArgumentError('Invalid solar term index $termIndex');
    }
    return GregorianDate(year, (termIndex >> 1) + 1, _solarTermDom(year, termIndex));
  }

  LunarYearInfo lunarYearInfo(int lunarYear) {
    final (leapMonth, monthMask, sfEpochDay) = _readLunarEntry(lunarYear);
    final count = leapMonth == 0 ? 12 : 13;
    final monthDays = List<int>.generate(
      count,
      (k) => ((monthMask >> k) & 1) == 1 ? 30 : 29,
      growable: false,
    );
    final total = monthDays.fold(0, (a, b) => a + b);
    final (stem, branch) = cycleIndices(lunarYear);
    return LunarYearInfo(
      lunarYear: lunarYear,
      springFestival: _civilFromDays(sfEpochDay),
      leapMonth: leapMonth == 0 ? null : leapMonth,
      monthDays: monthDays,
      totalDays: total,
      stemIndex: stem,
      branchIndex: branch,
    );
  }
}
