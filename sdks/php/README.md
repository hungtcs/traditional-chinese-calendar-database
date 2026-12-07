# TCCD PHP SDK

零第三方依赖的 PHP 8.1+ 中国农历与二十四节气查询库，直接读取 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制数据（1901–2100）。

## 使用示例
```php
<?php

use Tccd\CalendarDatabase;
use Tccd\Constants;
use Tccd\Locale;

$db = CalendarDatabase::fromFile('data/dist/calendar.bin');

// 公历 -> 农历
$day = $db->fromGregorian(2025, 7, 25);
echo $day->lunar->format(Locale::ZhHans); // 乙巳年闰六月初一

// 农历 -> 公历反查
$back = $db->fromLunar(2025, 6, 1, isLeapMonth: true);
echo $back->gregorian->iso(); // 2025-07-25

// 查询节气
$st = $db->solarTermDate(2025, 0);
echo Constants::solarTermName(0, Locale::ZhHans) . ' ' . $st->iso(); // 小寒 2025-01-05
```

## 运行测试
```bash
php -d zend.assertions=1 -d assert.exception=1 sdks/php/tests/test_tccd.php
```
