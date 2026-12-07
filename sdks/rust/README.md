# TCCD Rust SDK（`#![no_std]`）

零依赖、零堆分配、支持 `#![no_std]` 的 Rust 中国农历与二十四节气查询库，直接借用 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制切片（1901–2100），桌面端、WebAssembly 与嵌入式 Rust（`embassy` / `esp-rs` / `cortex-m`）均可直接使用。

## 特性

- **`#![no_std]` 且无需 `alloc`**：纯整数运算与位运算 CRC-32，零动态内存分配。
- **零拷贝**：`Database<'a>` 直接借用 `&'a [u8]`（配合 `include_bytes!` 可编译期静态内嵌）。
- **O(1) 双向查询**：公历 → 农历、农历 → 公历、24 节气与农历年结构均为常数时间。

---

## 使用示例

```rust
use tccd::{lunar_month_name, solar_term_name, zodiac_name, Database, Locale};

// 编译期内嵌 1,840 字节二进制数据（同样适用于 no_std 嵌入式固件）
static CALENDAR_BIN: &[u8] = include_bytes!("../../data/dist/calendar.bin");

fn main() {
    let db = Database::from_bytes(CALENDAR_BIN).expect("valid TCCD v1 binary");

    // 公历 -> 农历
    let day = db.from_gregorian(2025, 7, 25).unwrap();
    assert_eq!(day.lunar.year, 2025);
    assert_eq!(day.lunar.month, 6);
    assert_eq!(day.lunar.day, 1);
    assert!(day.lunar.is_leap_month);
    assert_eq!(zodiac_name(day.lunar.year, Locale::ZhHans), "蛇");

    // 农历 -> 公历反查
    let back = db.from_lunar(2025, 6, 1, true).unwrap();
    assert_eq!((back.gregorian.year, back.gregorian.month, back.gregorian.day), (2025, 7, 25));

    // 查询 2025 年小寒（index 0）
    let st = db.solar_term_date(2025, 0).unwrap();
    assert_eq!(solar_term_name(0, Locale::ZhHans), Some("小寒"));
    assert_eq!((st.year, st.month, st.day), (2025, 1, 5));

    // 冬月 / 腊月
    assert_eq!(lunar_month_name(11, Locale::ZhHans), Some("冬月"));
    assert_eq!(lunar_month_name(12, Locale::ZhHans), Some("腊月"));
}
```

---

## 运行测试

测试覆盖 IEEE CRC-32、异常防御及 1901–2100 全部 73,049 天双向往返校验：

```bash
cd sdks/rust && cargo test
```
