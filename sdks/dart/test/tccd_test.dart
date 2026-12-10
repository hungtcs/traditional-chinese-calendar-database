import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import '../lib/tccd.dart';

void expect(bool cond, String msg) {
  if (!cond) throw StateError('Assertion failed: $msg');
}

void main() {
  final root = Directory.fromUri(Platform.script.resolve('../../..')).path;
  expect(
    tccdCrc32(Uint8List.fromList(utf8.encode('123456789'))) == 0xcbf43926,
    'CRC-32 standard vector',
  );

  final vectors =
      jsonDecode(File('$root/spec/test-vectors.json').readAsStringSync())
          as Map<String, dynamic>;
  final binMeta = vectors['binary'] as Map<String, dynamic>;
  final raw = File('$root/${binMeta['path']}').readAsBytesSync();
  expect(raw.length == binMeta['size'], 'binary size');

  final db = CalendarDatabase.fromBytes(raw);
  expect(
    '0x${db.crc32.toRadixString(16).padLeft(8, '0')}' == binMeta['crc32'],
    'crc32',
  );
  expect(db.metadata.contains('Author: hungtcs'), 'metadata');

  final builtin = CalendarDatabase.openDefault();
  expect(builtin.crc32 == db.crc32, 'default crc32');
  expect(builtin.metadata == db.metadata, 'default metadata');

  // Corruption check
  final bad = Uint8List.fromList(raw);
  bad[100] ^= 0xff;
  var caught = false;
  try {
    CalendarDatabase.fromBytes(bad);
  } on FormatException {
    caught = true;
  }
  expect(caught, 'CRC-32 mismatch must throw');

  // Cross-language vectors
  for (final item in vectors['dates'] as List<dynamic>) {
    final v = item as Map<String, dynamic>;
    final g = v['gregorian'] as Map<String, dynamic>;
    final l = v['lunar'] as Map<String, dynamic>;
    final got = db.fromGregorian(g['year'] as int, g['month'] as int, g['day'] as int);
    expect(got.gregorian.iso == v['date'], 'date ${v['date']}');
    expect(got.weekday == v['weekday'], 'weekday ${v['date']}');
    expect(got.lunar.year == l['year'], 'lunar year');
    expect(got.lunar.month == l['month'], 'lunar month');
    expect(got.lunar.day == l['day'], 'lunar day');
    expect(got.lunar.isLeapMonth == l['isLeapMonth'], 'leap');
    expect(got.solarTerm == v['solarTerm'], 'solarTerm');

    final back = db.fromLunar(
      l['year'] as int,
      l['month'] as int,
      l['day'] as int,
      l['isLeapMonth'] as bool,
    );
    expect(back.gregorian == got.gregorian, 'reverse ${v['date']}');
  }

  // Formatting & LunarYearInfo
  final d2025 = db.fromGregorian(2025, 1, 1);
  expect(d2025.lunar.format(TccdLocale.zhHans) == '甲辰年腊月初二', 'zh-Hans');
  expect(d2025.lunar.format(TccdLocale.zhHant) == '甲辰年臘月初二', 'zh-Hant');
  final info = db.lunarYearInfo(2025);
  expect(info.leapMonth == 6 && info.totalDays == 384, '2025 info');

  // Full 73,049-day round-trip
  final lines = File('$root/data/intermediate/days.ndjson').readAsLinesSync();
  expect(lines.length == 73049, '73049 lines');
  for (final line in lines) {
    final rec = jsonDecode(line) as Map<String, dynamic>;
    final parts = (rec['date'] as String).split('-').map(int.parse).toList();
    final l = rec['lunar'] as Map<String, dynamic>;
    final got = db.fromGregorian(parts[0], parts[1], parts[2]);
    expect(got.weekday == rec['weekday'], 'wd');
    expect(
      got.lunar.year == l['year'] &&
          got.lunar.month == l['month'] &&
          got.lunar.day == l['day'] &&
          got.lunar.isLeapMonth == l['isLeapMonth'],
      'lunar',
    );
    expect(got.solarTerm == rec['solarTerm'], 'st');

    final back = db.fromLunar(
      l['year'] as int,
      l['month'] as int,
      l['day'] as int,
      l['isLeapMonth'] as bool,
    );
    expect(back.gregorian.iso == rec['date'], 'reverse');
  }

  stdout.writeln('All Dart SDK tests passed! Verified ${lines.length} days (both directions)');
}
