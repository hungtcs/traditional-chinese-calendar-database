# TCCD Dart / Flutter SDK

零第三方依赖的 Dart 3 / Flutter 中国农历与二十四节气查询库，直接读取 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制数据（1901–2100），一套代码通吃 iOS / Android / 桌面 / Web。

## 使用示例

```dart
import 'dart:io';
import 'package:tccd/tccd.dart';

// Flutter 可通过 rootBundle.load('assets/calendar.bin') 获取 Uint8List
final bytes = File('data/dist/calendar.bin').readAsBytesSync();
final db = CalendarDatabase.fromBytes(bytes);

// 公历 -> 农历
final day = db.fromGregorian(2025, 7, 25);
print(day.lunar.format(TccdLocale.zhHans)); // 乙巳年闰六月初一

// 农历 -> 公历反查
final back = db.fromLunar(2025, 6, 1, true);
print(back.gregorian.iso); // 2025-07-25

// 查询节气
final st = db.solarTermDate(2025, 0);
print('${solarTermName(0, TccdLocale.zhHans)} ${st.iso}'); // 小寒 2025-01-05
```

## 运行测试

无需 `pub get` 即可直接跑通全部 73,049 天双向校验：

```bash
dart sdks/dart/test/tccd_test.dart
```
