# TCCD Java SDK（Java 11+ / Kotlin / Android）

零第三方依赖的 Java 11+ 中国农历与二十四节气查询库，直接读取 **1,840 字节** 的 [TCCD v1](../../spec/binary-format.md) 二进制数据（1901–2100），Java 后端、Kotlin 与 Android 均可直接使用。

## 使用示例
```java
import io.github.hungtcs.tccd.CalendarDatabase;
import io.github.hungtcs.tccd.Constants;
import java.nio.file.Path;

CalendarDatabase db = CalendarDatabase.fromFile(Path.of("data/dist/calendar.bin"));

// 公历 -> 农历
var day = db.fromGregorian(2025, 7, 25);
System.out.println(day.lunar.format(Constants.Locale.ZH_HANS)); // 乙巳年闰六月初一

// 农历 -> 公历反查
var back = db.fromLunar(2025, 6, 1, true);
System.out.println(back.gregorian); // 2025-07-25

// 查询节气
var st = db.solarTermDate(2025, 0);
System.out.println(Constants.solarTermName(0, Constants.Locale.ZH_HANS) + " " + st); // 小寒 2025-01-05
```

## 编译与运行测试
无需 Maven 即可用纯 `javac`/`java` 跑通全部 73,049 天双向校验：
```bash
javac -d /tmp/tccd-java \
  sdks/java/src/main/java/io/github/hungtcs/tccd/*.java \
  sdks/java/src/test/java/io/github/hungtcs/tccd/*.java
java -cp /tmp/tccd-java io.github.hungtcs.tccd.CalendarDatabaseTest .
```
