# TCCD Python SDK

零第三方依赖的 Python 3.9+ 中国农历与二十四节气查询库，直接读取 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制数据（1901–2100），仅使用 Python 标准库（`struct`、`zlib`、`datetime`、`dataclasses`）。

## 安装

```bash
pip install ./sdks/python
```

---

## 使用示例

```python
from tccd import (
    CalendarDatabase,
    get_solar_term_name,
    get_stem_branch,
    get_zodiac,
)

db = CalendarDatabase.from_file("data/dist/calendar.bin")

# 公历 -> 农历
day = db.from_gregorian(2025, 7, 25)
print(day.lunar.format("zh-Hans"))          # 乙巳年闰六月初一
print(get_stem_branch(day.lunar.year))      # 乙巳
print(get_zodiac(day.lunar.year, "zh-Hans"))# 蛇

# 农历 -> 公历反查
back = db.from_lunar(2025, 6, 1, is_leap_month=True)
print(back.iso_date)                        # 2025-07-25

# 全年 24 节气
terms = db.get_solar_terms(2025)
print(get_solar_term_name(terms[0].index, "zh-Hans"), terms[0].gregorian)  # 小寒 2025-01-05

# 农历年结构
info = db.get_lunar_year_info(2025)
print(info.spring_festival, info.leap_month, info.total_days)  # 2025-01-29 6 384
```

---

## 运行测试

测试覆盖全部跨语言测试向量（`spec/test-vectors.json`）及 1901–2100 全部 73,049 天双向往返校验：

```bash
python3 -m unittest discover -s sdks/python/tests -v
```
