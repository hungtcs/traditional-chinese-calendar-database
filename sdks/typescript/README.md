# TCCD TypeScript / JavaScript SDK

零运行时依赖、开箱即用的中国农历与二十四节气查询库，内置 **1.9 KB** [TCCD v1](../../spec/binary-format.md) 二进制数据库（1901–2100，含作者签名与 CRC-32 校验），支持 **浏览器、Node.js、Deno、Bun 与 Edge Workers**。

## 特性

- **开箱即用 & 极致轻量**：内置 200 年完整数据，浏览器 IIFE 产物（含内置数据库）gzip 仅约 **5.1 KB**，无需额外下载或部署 `calendar.bin`。
- **零依赖原地位运算**：无需 `pako` / `zlib`，O(1) 随机查询公历 ↔ 农历与二十四节气。
- **简繁双语支持**：内置 `zh-Hans`（冬月/腊月）与 `zh-Hant`（冬月/臘月）格式化常量与工具函数。
- **多格式产物**：由 `tsdown` 打包输出 ESM（`dist/index.js`）、CJS（`dist/index.cjs`）与浏览器 IIFE（`dist/index.iife.js`，挂载 `window.ChineseCalendar`）。

---

## 使用示例

### ESM（浏览器 / 打包工具 / Node）

```ts
import {
  CalendarDatabase,
  formatLunarDate,
  getSolarTermName,
  getZodiac,
} from "traditional-chinese-calendar-database";

// 直接使用内置数据库（无需下载 calendar.bin）
const db = CalendarDatabase.default();
console.log(db.metadata); // Author: hungtcs | https://github.com/hungtcs/traditional-chinese-calendar-database | MIT

// 如需加载自定义二进制文件，也支持：
// const db = await CalendarDatabase.load("/calendar.bin");
// const db = CalendarDatabase.fromBytes(bytes);

// 公历 -> 农历 & 节气
const day = db.fromGregorian(2025, 7, 25);
console.log(formatLunarDate(day.lunar, "zh-Hans")); // 乙巳年闰六月初一
console.log(getZodiac(day.lunar.year, "zh-Hans")); // 蛇

// 农历 -> 公历反查
const back = db.fromLunar(2025, 6, 1, true);
console.log(back.date); // 2025-07-25

// 全年 24 节气
const terms = db.getSolarTerms(2025);
console.log(getSolarTermName(terms[0].index, "zh-Hans"), terms[0].date); // 小寒 2025-01-05
```

### 浏览器 `<script>` 直引（IIFE）

```html
<script src="./dist/index.iife.js"></script>
<script>
  const db = ChineseCalendar.CalendarDatabase.default();
  const today = db.fromDate(new Date());
  console.log(
    today.date,
    ChineseCalendar.formatLunarDate(today.lunar, "zh-Hans"),
  );
</script>
```

---

## 核心 API

- `CalendarDatabase.fromBytes(bytes: Uint8Array | ArrayBuffer)`：同步加载并校验魔数与 CRC-32。
- `CalendarDatabase.load(url, init?)`：通过 `fetch` 异步加载。
- `db.fromGregorian(year, month, day)` / `db.fromDate(date, useUtc?)`：公历查询农历、星期、干支索引、节气。
- `db.fromLunar(year, month, day, isLeapMonth?)`：农历反查公历（严格校验闰月与大小月天数）。
- `db.getSolarTerms(year)` / `db.getSolarTermDate(year, termIndex)`：查询 24 节气公历日期。
- `db.getLunarYearInfo(lunarYear)`：获取农历年春节、闰月、各月天数与总天数。

---

## 开发与测试

```bash
pnpm --filter traditional-chinese-calendar-database build
pnpm --filter traditional-chinese-calendar-database typecheck
pnpm --filter traditional-chinese-calendar-database test
```
