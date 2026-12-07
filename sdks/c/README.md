# TCCD C / C++ SDK（桌面端 + 嵌入式通用）

面向普通 C/C++ 项目与嵌入式平台（Arduino、PlatformIO、ESP-IDF、STM32、裸机 MCU）的 **TCCD v1** 解码与查询库。

## 特性
- **极小体积**：200 年完整数据（1901–2100，73,049 天）内嵌仅 **1,840 字节**；CRC-32 采用位运算实现，无 1 KB 查找表。
- **零依赖、零动态内存、零浮点**：仅依赖 `<stdint.h>`、`<stddef.h>`、`<stdbool.h>`，全栈 O(1) 整数运算，兼容 `-fno-exceptions` / `-fno-rtti`。
- **支持 AVR `PROGMEM`**：在 AVR（如 Arduino Uno）上定义 `TCCD_USE_PROGMEM` 即可直接从 Flash 读取，RAM 占用仅约 40 字节。

---

## 接入方式

### 1. 普通 C / C++（CMake）
```cmake
add_subdirectory(path/to/sdks/c)
target_link_libraries(your_app PRIVATE tccd::tccd)
```

C99 示例：
```c
#include "tccd.h"
#include "tccd_data.h"

tccd_db db;
if (tccd_init(&db, TCCD_CALENDAR_DATA, TCCD_CALENDAR_DATA_SIZE) == TCCD_OK) {
  tccd_date d;
  tccd_from_gregorian(&db, 2025, 7, 25, &d);
  // d.lunar: 2025年闰六月初一, d.weekday: 5, d.solar_term: -1
}
```

C++17 示例（无异常，返回 `std::optional`）：
```cpp
#include "tccd.hpp"
#include "tccd_data.h"

auto db = tccd::Database::from_bytes(TCCD_CALENDAR_DATA, TCCD_CALENDAR_DATA_SIZE);
if (db) {
  if (auto d = db->from_gregorian(2025, 7, 25)) {
    // d->lunar.year == 2025, d->lunar.month == 6, d->lunar.is_leap_month == true
  }
}
```

> 也支持运行时从文件读取 `data/dist/calendar.bin` 后传入 `tccd_init(&db, buf, len)`。

### 2. ESP-IDF
将 `sdks/c/` 整个目录放入工程的 `components/tccd/`（或通过 `EXTRA_COMPONENT_DIRS` 指向），`CMakeLists.txt` 会自动识别 `ESP_PLATFORM` 并注册组件。在代码中直接 `#include "tccd.h"` 和 `#include "tccd_data.h"`。

### 3. Arduino / PlatformIO
- **Arduino IDE**：将 `sdks/c/` 打包为 zip 后通过「项目 → 加载库 → 添加 .ZIP 库」导入，参考 `examples/arduino_basic/arduino_basic.ino`。
- **PlatformIO**：在 `platformio.ini` 的 `lib_deps` 中直接指向 `sdks/c/` 路径即可。
- **AVR 单片机（如 Uno / Nano）**：添加编译宏 `-DTCCD_USE_PROGMEM`，1,840 字节数据将完全驻留 Flash。
