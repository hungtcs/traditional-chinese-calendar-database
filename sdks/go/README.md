# TCCD Go SDK

零第三方依赖的 Go 1.21+ 中国农历与二十四节气查询库，直接读取 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制数据（1901–2100），仅使用 Go 标准库（`encoding/binary`、`hash/crc32`、`time`）。

## 安装

```bash
go get github.com/hungtcs/traditional-chinese-calendar-database/sdks/go
```

---

## 使用示例

```go
package main

import (
	"fmt"
	"log"

	tccd "github.com/hungtcs/traditional-chinese-calendar-database/sdks/go"
)

func main() {
	// 也可搭配 //go:embed calendar.bin 后调用 tccd.Parse(embeddedBytes)
	db, err := tccd.LoadFile("data/dist/calendar.bin")
	if err != nil {
		log.Fatal(err)
	}

	// 公历 -> 农历
	day, err := db.FromGregorian(2025, 7, 25)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(day.Lunar.Format(tccd.LocaleZhHans)) // 乙巳年闰六月初一

	// 农历 -> 公历反查
	back, err := db.FromLunar(2025, 6, 1, true)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(back.Gregorian.ISO()) // 2025-07-25

	// 查询全年 24 节气
	terms, _ := db.SolarTerms(2025)
	fmt.Println(tccd.SolarTermName(terms[0].Index, tccd.LocaleZhHans), terms[0].Gregorian.ISO()) // 小寒 2025-01-05
}
```

---

## 运行测试

测试覆盖全部跨语言测试向量（`spec/test-vectors.json`）及 1901–2100 全部 73,049 天双向往返校验：

```bash
cd sdks/go && go test -v ./...
```
