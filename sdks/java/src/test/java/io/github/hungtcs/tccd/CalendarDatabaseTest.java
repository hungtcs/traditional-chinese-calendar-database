package io.github.hungtcs.tccd;

import java.io.BufferedReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class CalendarDatabaseTest {
  private static void check(boolean cond, String msg) {
    if (!cond) throw new AssertionError(msg);
  }

  public static void main(String[] args) throws Exception {
    Path repoRoot = Path.of(args.length > 0 ? args[0] : ".").toAbsolutePath();
    byte[] raw = Files.readAllBytes(repoRoot.resolve("data/dist/calendar.bin"));
    check(raw.length == 1930, "expected 1930 bytes");

    CalendarDatabase db = CalendarDatabase.fromBytes(raw);
    check(db.getStartYear() == 1901 && db.getEndYear() == 2100, "range mismatch");
    check(db.getCrc32() == 0xde5c52f0L, "crc32 mismatch");
    check(db.getMetadata().contains("Author: hungtcs"), "metadata mismatch");

    CalendarDatabase builtin = CalendarDatabase.openDefault();
    check(builtin.getCrc32() == db.getCrc32(), "default crc32 mismatch");
    check(builtin.getMetadata().equals(db.getMetadata()), "default metadata mismatch");

    // Tampering with metadata must fail CRC-32
    byte[] badMeta = raw.clone();
    badMeta[badMeta.length - 8] ^= (byte) 0x01;
    boolean caughtMeta = false;
    try {
      CalendarDatabase.fromBytes(badMeta);
    } catch (IllegalArgumentException e) {
      caughtMeta = true;
    }
    check(caughtMeta, "expected metadata tamper CRC-32 failure");

    // Corruption check
    byte[] bad = raw.clone();
    bad[100] ^= (byte) 0xff;
    boolean caught = false;
    try {
      CalendarDatabase.fromBytes(bad);
    } catch (IllegalArgumentException e) {
      caught = true;
    }
    check(caught, "expected CRC-32 failure");

    // Formatting (冬月/腊月/臘月) & LunarYearInfo
    CalendarDatabase.CalendarDate d2025 = db.fromGregorian(2025, 1, 1);
    check("甲辰年腊月初二".equals(d2025.lunar.format(Constants.Locale.ZH_HANS)), "zh-Hans format");
    check("甲辰年臘月初二".equals(d2025.lunar.format(Constants.Locale.ZH_HANT)), "zh-Hant format");
    CalendarDatabase.LunarYearInfo info = db.lunarYearInfo(2025);
    check(info.leapMonth == 6 && info.totalDays == 384, "2025 lunar year info");

    // Invalid dates
    for (int[] badG : new int[][] {{1900, 12, 31}, {2101, 1, 1}, {2025, 2, 29}, {2100, 2, 29}}) {
      boolean threw = false;
      try {
        db.fromGregorian(badG[0], badG[1], badG[2]);
      } catch (RuntimeException e) {
        threw = true;
      }
      check(threw, "expected error for invalid gregorian");
    }

    // Full 73,049-day bidirectional verification
    Pattern p =
        Pattern.compile(
            "\\{\"date\":\"(\\d{4})-(\\d{2})-(\\d{2})\",\"weekday\":(\\d),"
                + "\"lunar\":\\{\"year\":(\\d{4}),\"month\":(\\d+),\"day\":(\\d+),"
                + "\"isLeapMonth\":(true|false)\\},\"solarTerm\":(null|\\d+)\\}");

    int count = 0;
    try (BufferedReader br =
        Files.newBufferedReader(
            repoRoot.resolve("data/intermediate/days.ndjson"), StandardCharsets.UTF_8)) {
      String line;
      while ((line = br.readLine()) != null) {
        Matcher m = p.matcher(line);
        check(m.matches(), "failed to parse line: " + line);
        int gy = Integer.parseInt(m.group(1));
        int gm = Integer.parseInt(m.group(2));
        int gd = Integer.parseInt(m.group(3));
        int wd = Integer.parseInt(m.group(4));
        int ly = Integer.parseInt(m.group(5));
        int lm = Integer.parseInt(m.group(6));
        int ld = Integer.parseInt(m.group(7));
        boolean leap = Boolean.parseBoolean(m.group(8));
        int st = "null".equals(m.group(9)) ? CalendarDatabase.NO_SOLAR_TERM : Integer.parseInt(m.group(9));

        CalendarDatabase.CalendarDate got = db.fromGregorian(gy, gm, gd);
        check(got.weekday == wd, "weekday mismatch at " + got.gregorian);
        check(got.lunar.year == ly && got.lunar.month == lm && got.lunar.day == ld
            && got.lunar.isLeapMonth == leap, "lunar mismatch at " + got.gregorian);
        check(got.solarTerm == st, "solarTerm mismatch at " + got.gregorian);

        CalendarDatabase.CalendarDate back = db.fromLunar(ly, lm, ld, leap);
        check(back.gregorian.equals(got.gregorian), "reverse mismatch at " + got.gregorian);
        count++;
      }
    }
    check(count == 73049, "expected 73049 days, got " + count);
    System.out.println("All Java SDK tests passed! Verified " + count + " days (both directions)");
  }
}
