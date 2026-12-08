# 传统中国农历数据库（Traditional Chinese Calendar Database）

> **数据来源于[香港天文台（Hong Kong Observatory）](https://www.hko.gov.hk/tc/index.html)，请遵守相关协议使用。**

提供 **1901 年至 2100 年**（共 200 年、73,049 天）的公历与农历日期对照数据，包含**二十四节气**、**星期**、**闰月与大小月结构**，并面向多语言 SDK 提供紧凑二进制数据格式。

- **在线演示（万年历 + TCCD 二进制检查器）**：[https://hungtcs.github.io/traditional-chinese-calendar-database/](https://hungtcs.github.io/traditional-chinese-calendar-database/)
- **设计详解（博客文章）**：[时隔六年重构农历数据库：把 200 年历法与节气压进 1,840 字节](https://blog.hungtcs.top/2026/12/08/27-%E9%87%8D%E6%9E%84%E4%BC%A0%E7%BB%9F%E4%B8%AD%E5%9B%BD%E5%86%9C%E5%8E%86%E6%95%B0%E6%8D%AE%E5%BA%93/)

---

## 架构概览

本项目按“原始数据 → 解析器 → 中间格式 → 压缩器 → 多语言 SDK”分层组织：

```text
traditional-chinese-calendar-database/
├── data/
│   ├── raw/                  # [只读] 香港天文台原始文本（1901.txt ~ 2100.txt）
│   ├── intermediate/         # [解析器产物] 规范化中间数据（manifest.json / days.ndjson / lunar-years.json）
│   └── dist/                 # [压缩器产物] 紧凑二进制数据库文件（calendar.bin，1,840 B）
├── spec/                     # 跨语言二进制格式规范（binary-format.md）与一致性测试向量（test-vectors.json）
├── tools/                    # TypeScript 数据处理 CLI（tccd: parse / encode / verify / vectors）
├── sdks/
│   ├── typescript/           # 零依赖通用 TypeScript/JavaScript SDK（tsdown 打包 ESM / CJS / IIFE）
│   ├── c/                    # 零动态内存 C99 / C++17 SDK（桌面 CMake + Arduino / PlatformIO / ESP-IDF）
│   ├── python/               # 零依赖 Python 3.9+ SDK
│   ├── go/                   # 零依赖 Go 1.21+ SDK
│   ├── rust/                 # 零依赖 #![no_std] Rust SDK（桌面与嵌入式通用）
│   ├── swift/                # 零依赖 Swift Package（iOS / macOS / watchOS，严格 Sendable）
│   ├── java/                 # 零依赖 Java 11+ SDK（Java / Kotlin / Android 通用）
│   ├── dart/                 # 零依赖 Dart 3 / Flutter SDK
│   └── php/                  # 零依赖 PHP 8.1+ SDK
└── apps/
    └── web/                  # 宣纸朱砂风万年历 Web App（React 19 + Vite 8 + Chakra UI v3）
```

---

## 快速开始

需要 Node.js（推荐 22+）与 `pnpm`。

```bash
# 安装依赖
pnpm install

# 查看 CLI 帮助
pnpm tccd --help

# 解析全部 200 年原始数据到 data/intermediate/
pnpm parse

# 编码生成 1.8 KB 紧凑二进制 data/dist/calendar.bin（含全量往返校验）
pnpm encode

# 校验 raw == intermediate == binary 全部 73,049 天 100% 一致
pnpm verify

# 构建 TypeScript SDK（ESM / CJS / Browser IIFE）
pnpm build

# 启动或构建万年历 Web App（含实时 TCCD 二进制检查器）
pnpm dev:web
pnpm build:web

# 运行全仓库类型检查与单元测试
pnpm typecheck
pnpm test
```

---

## 多语言 SDK

所有语言 SDK 均零第三方依赖，共享同一份 **1,840 字节** 的 [data/dist/calendar.bin](data/dist/calendar.bin)，并全部通过 1901–2100 共 73,049 天双向查询一致性校验：

| 语言 / 平台                  | 文档与目录                                             | 核心特性                                                                                                   |
| ---------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **TypeScript / JavaScript**  | [sdks/typescript/README.md](sdks/typescript/README.md) | 浏览器 / Node / Deno / Bun 通用，`tsdown` 产出 ESM / CJS / IIFE                                            |
| **C / C++（桌面 + 嵌入式）** | [sdks/c/README.md](sdks/c/README.md)                   | C99 + C++17（`-fno-exceptions`）、零 `malloc`、支持 CMake / ESP-IDF / Arduino / PlatformIO / AVR `PROGMEM` |
| **Python**                   | [sdks/python/README.md](sdks/python/README.md)         | 纯 Python 3.9+ 标准库实现                                                                                  |
| **Go**                       | [sdks/go/README.md](sdks/go/README.md)                 | 纯 Go 1.21+ 标准库实现，支持 `//go:embed`                                                                  |
| **Rust**                     | [sdks/rust/README.md](sdks/rust/README.md)             | `#![no_std]` 零堆分配，桌面 / WASM / 嵌入式通用                                                            |
| **Swift**                    | [sdks/swift/README.md](sdks/swift/README.md)           | Swift Package（iOS / macOS / watchOS），严格 `Sendable`                                                    |
| **Java / Kotlin / Android**  | [sdks/java/README.md](sdks/java/README.md)             | 纯 Java 11+ 标准库实现，JVM 与 Android 通吃                                                                |
| **Dart / Flutter**           | [sdks/dart/README.md](sdks/dart/README.md)             | 纯 Dart 3 实现，跨端 App 通用                                                                              |
| **PHP**                      | [sdks/php/README.md](sdks/php/README.md)               | 纯 PHP 8.1+ 实现（Composer PSR-4）                                                                         |

完整二进制协议详见 [spec/binary-format.md](spec/binary-format.md)，跨语言测试向量详见 [spec/test-vectors.json](spec/test-vectors.json)。

---

## 中间数据格式（`data/intermediate/`）

解析器（`tccd parse`）会输出 3 个规范化文件：

| 文件               | 说明                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `manifest.json`    | 元数据（覆盖日期范围、总天数、24 节气索引名称表、37 年香港夏令时备注）                         |
| `days.ndjson`      | 全部 73,049 天，每行一条紧凑 JSON 记录（NDJSON 格式，便于流式处理与 `rg`/`jq` 检索）           |
| `lunar-years.json` | 按农历年聚合的结构表（春节公历日期、闰月、各月天数 29/30、是否完整年），供二进制压缩器直接编码 |

`days.ndjson` 单行示例：

```json
{"date":"2025-01-01","weekday":3,"lunar":{"year":2024,"month":12,"day":2,"isLeapMonth":false},"solarTerm":null}
{"date":"2025-01-05","weekday":0,"lunar":{"year":2024,"month":12,"day":6,"isLeapMonth":false},"solarTerm":0}
```

字段约定：

- `date`：ISO 8601 公历日期 `YYYY-MM-DD`。
- `weekday`：`0..6`（`0` = 星期日，`1` = 星期一，…，`6` = 星期六，与 JS `Date.prototype.getDay()` 一致）。
- `lunar`：数值化农历日期 `{ year, month, day, isLeapMonth }`（干支与生肖可由 `lunar.year` 精确派生）。
- `solarTerm`：`0..23`（`0` = 小寒，`1` = 大寒，…，`23` = 冬至），无节气时为 `null`。

---

## 原始数据勘误与自动修正记录

`data/raw/` 严格保持香港天文台原始文件只读不改。在对 1901–2100 全部 200 个文件执行数学与历法交叉校验时，发现原始数据存在以下问题，解析器已在产出中间数据时**自动修正**并输出 warning：

### 1. `data/raw/2051.txt`：全年星期列整体偏移 1 天

- **现象**：2051 年全部 365 天的星期均比真实公历早了 1 天。
  - 例如 `2051年1月1日` 实为**星期日**（`2050-12-31` 为星期六），原文误写为 `星期六`；
  - `2051年12月31日` 原文误写为 `星期六`，导致与 `2052年1月1日`（`星期一`）之间凭空跳过了星期日。
  - 该文件的农历日期和二十四节气均正常，不受影响。
- **修正方式**：解析器始终依据公历日期通过 UTC 数学计算真实星期（`Date.UTC(...).getUTCDay()`）写入输出，并将原始文件中的 365 处星期偏差记录为 warning。

### 2. `data/raw/2058.txt`：年份标题干支笔误

- **现象**：第 1 行标题写为 `2058(丙寅 - 肖虎)年公曆與農曆日期對照表`。按六十甲子推算，2058 年应为 **戊寅**（1998 戊寅 + 60 年；`丙寅` 为 1986 / 2046 年）。
- **修正方式**：解析器以数学干支公式 `(lunarYear - 4) % 10 / 12` 校验并修正为 `戊寅`，同时输出 warning。

### 3. 标题生肖用字不统一（`肖犬` / `肖狗`）

- **现象**：部分年份（如 `1910.txt`）标题使用 `肖犬`，其余年份使用 `肖狗`。
- **修正方式**：解析校验阶段将 `犬` 归一化为 `狗`。

### 4. 香港夏令时尾部备注行

- **现象**：1941–1976 及 1979 年共 37 个文件末尾附有一行香港夏令时实施说明（如 `香港於1941年6月15日至9月30日期間實施了夏令時間...`）。
- **处理方式**：解析器将其从逐日行中剥离，完整保留在 `data/intermediate/manifest.json` 的 `dstNotes` 字段中。

---

## 数据完整性校验

`tools/test/data-integrity.test.ts` 对全部 200 年解析结果执行以下自动化校验：

- **公历时间轴**：73,049 天严格按 +1 天连续，星期 100% 与公历一致，49 个公历闰日准确（含 2000 闰年、2100 非闰年）。
- **公历 ↔ 农历双射**：全部 73,049 天一一对应，无重复、无越界。
- **天文学历法规则**：
  - 200 年所有**冬至**均落在农历常规十一月（冬月）；
  - 全部闰月严格遵守**无中气置闰法**（不含任何中气）；
  - 全部 4,800 个节气按 `0..23` 顺序出现，相邻节气间隔严格在 **14–16 天**；
  - 全部春节落在公历 `01-21` ~ `02-20`，完整平年 353–355 天、完整闰年 383–385 天。
- **年表无损重建**：仅凭 `lunar-years.json` 推演 1901–2099 全部 199 个完整农历年，与 `days.ndjson` 逐日逐字段 100% 一致。

---

## License

MIT
