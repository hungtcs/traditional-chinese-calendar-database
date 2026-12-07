# TCCD Swift SDK（iOS / macOS / watchOS）

零第三方依赖的 Swift Package（严格 `Sendable` 并发安全），直接读取 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制数据（1901–2100）。

## 使用示例
```swift
import Foundation
import TCCD

let data = try Data(contentsOf: URL(fileURLWithPath: "data/dist/calendar.bin"))
let db = try CalendarDatabase(data: data)

// 公历 -> 农历
let day = try db.fromGregorian(year: 2025, month: 7, day: 25)
print(day.lunar.formatted(locale: .zhHans)) // 乙巳年闰六月初一

// 农历 -> 公历反查
let back = try db.fromLunar(year: 2025, month: 6, day: 1, isLeapMonth: true)
print(back.gregorian.iso) // 2025-07-25

// 查询节气
let st = try db.solarTermDate(year: 2025, termIndex: 0)
print(Constants.solarTermName(0, locale: .zhHans), st.iso) // 小寒 2025-01-05
```

## 运行测试
```bash
cd sdks/swift && swift test
```
