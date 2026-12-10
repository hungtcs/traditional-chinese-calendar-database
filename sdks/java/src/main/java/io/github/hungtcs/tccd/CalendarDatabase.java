package io.github.hungtcs.tccd;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.zip.CRC32;

public final class CalendarDatabase {
  private static final int FLAG_HAS_METADATA = 0x01;
  private static final int HEADER_SIZE = 36;
  private static final int FOOTER_SIZE = 4;
  private static final int LUNAR_ENTRY_SIZE = 3;
  private static final int SOLAR_TERM_ENTRY_SIZE = 6;
  public static final int NO_SOLAR_TERM = -1;

  public static final class LunarDate {
    public final int year;
    public final int month;
    public final int day;
    public final boolean isLeapMonth;

    public LunarDate(int year, int month, int day, boolean isLeapMonth) {
      this.year = year;
      this.month = month;
      this.day = day;
      this.isLeapMonth = isLeapMonth;
    }

    public String format(Constants.Locale locale) {
      String leap = isLeapMonth ? (locale == Constants.Locale.ZH_HANS ? "闰" : "閏") : "";
      return Constants.stemBranch(year)
          + "年"
          + leap
          + Constants.lunarMonthName(month, locale)
          + Constants.LUNAR_DAY_NAMES[day - 1];
    }
  }

  public static final class CalendarDate {
    public final LocalDate gregorian;
    public final int weekday; // 0 = Sunday .. 6 = Saturday
    public final LunarDate lunar;
    public final int stemIndex;
    public final int branchIndex;
    public final int solarTerm; // 0..23 or NO_SOLAR_TERM (-1)

    public CalendarDate(
        LocalDate gregorian,
        int weekday,
        LunarDate lunar,
        int stemIndex,
        int branchIndex,
        int solarTerm) {
      this.gregorian = gregorian;
      this.weekday = weekday;
      this.lunar = lunar;
      this.stemIndex = stemIndex;
      this.branchIndex = branchIndex;
      this.solarTerm = solarTerm;
    }
  }

  public static final class LunarYearInfo {
    public final int lunarYear;
    public final LocalDate springFestival;
    public final int leapMonth; // 0 if none, 1..12 otherwise
    public final int[] monthDays;
    public final int totalDays;
    public final int stemIndex;
    public final int branchIndex;

    public LunarYearInfo(
        int lunarYear,
        LocalDate springFestival,
        int leapMonth,
        int[] monthDays,
        int totalDays,
        int stemIndex,
        int branchIndex) {
      this.lunarYear = lunarYear;
      this.springFestival = springFestival;
      this.leapMonth = leapMonth;
      this.monthDays = monthDays;
      this.totalDays = totalDays;
      this.stemIndex = stemIndex;
      this.branchIndex = branchIndex;
    }
  }

  private final byte[] bytes;
  private final int startYear;
  private final int endYear;
  private final int yearCount;
  private final long crc32;
  private final String metadata;
  private final int preMonth;
  private final boolean preIsLeap;
  private final int preDay;
  private final int preMonthLen;
  private final int preNextMonthLen;
  private final int[] solarBaseDays = new int[24];
  private final int solarOffset;
  private final LocalDate minDate;
  private final LocalDate maxDate;

  private CalendarDatabase(byte[] raw) {
    if (raw == null || raw.length < HEADER_SIZE + FOOTER_SIZE) {
      throw new IllegalArgumentException("Buffer too short");
    }
    if (raw[0] != 'T' || raw[1] != 'C' || raw[2] != 'C' || raw[3] != 'D') {
      throw new IllegalArgumentException("Invalid magic bytes");
    }
    if ((raw[4] & 0xff) != 1) {
      throw new IllegalArgumentException("Unsupported version " + (raw[4] & 0xff));
    }
    int flags = raw[5] & 0xff;
    if ((flags & ~FLAG_HAS_METADATA) != 0) {
      throw new IllegalArgumentException("Unsupported flags " + flags);
    }

    int startYear = readU16LE(raw, 6);
    int yearCount = readU16LE(raw, 8);
    if (yearCount < 1) {
      throw new IllegalArgumentException("Invalid yearCount");
    }

    int metaOffset = HEADER_SIZE + yearCount * (LUNAR_ENTRY_SIZE + SOLAR_TERM_ENTRY_SIZE);
    String metadata = "";
    int expectedSize = metaOffset + FOOTER_SIZE;
    if ((flags & FLAG_HAS_METADATA) != 0) {
      if (raw.length < metaOffset + 2 + FOOTER_SIZE) {
        throw new IllegalArgumentException("Buffer too short for metadata header");
      }
      int metaLen = readU16LE(raw, metaOffset);
      expectedSize = metaOffset + 2 + metaLen + FOOTER_SIZE;
      if (raw.length != expectedSize) {
        throw new IllegalArgumentException(
            "Invalid file size " + raw.length + ", expected " + expectedSize);
      }
      metadata = new String(raw, metaOffset + 2, metaLen, StandardCharsets.UTF_8);
    } else if (raw.length != expectedSize) {
      throw new IllegalArgumentException(
          "Invalid file size " + raw.length + ", expected " + expectedSize);
    }

    int payloadLen = raw.length - FOOTER_SIZE;
    long storedCrc = readU32LE(raw, payloadLen);
    CRC32 crc = new CRC32();
    crc.update(raw, 0, payloadLen);
    long computedCrc = crc.getValue();
    if (storedCrc != computedCrc) {
      throw new IllegalArgumentException(
          String.format("CRC-32 mismatch: stored 0x%08x, computed 0x%08x", storedCrc, computedCrc));
    }

    this.bytes = Arrays.copyOf(raw, raw.length);
    this.startYear = startYear;
    this.yearCount = yearCount;
    this.endYear = startYear + yearCount - 1;
    this.crc32 = storedCrc;
    this.metadata = metadata;

    int preRaw = readU16LE(this.bytes, 10);
    this.preMonth = preRaw & 0x0f;
    this.preIsLeap = ((preRaw >>> 4) & 1) == 1;
    this.preDay = (preRaw >>> 5) & 0x1f;
    this.preMonthLen = ((preRaw >>> 10) & 1) == 1 ? 30 : 29;
    this.preNextMonthLen = ((preRaw >>> 11) & 1) == 1 ? 30 : 29;

    for (int t = 0; t < 24; t++) {
      this.solarBaseDays[t] = this.bytes[12 + t] & 0xff;
    }
    this.solarOffset = HEADER_SIZE + yearCount * LUNAR_ENTRY_SIZE;
    this.minDate = LocalDate.of(this.startYear, 1, 1);
    this.maxDate = LocalDate.of(this.endYear, 12, 31);
  }

  private static volatile CalendarDatabase defaultInstance;

  /** Open the built-in TCCD v1 calendar database embedded in this SDK (1901-2100). */
  public static CalendarDatabase openDefault() {
    CalendarDatabase inst = defaultInstance;
    if (inst == null) {
      inst = new CalendarDatabase(TccdData.internalBytes());
      defaultInstance = inst;
    }
    return inst;
  }

  public static CalendarDatabase fromBytes(byte[] raw) {
    return new CalendarDatabase(raw);
  }

  public static CalendarDatabase fromFile(Path path) throws IOException {
    return new CalendarDatabase(Files.readAllBytes(path));
  }

  public int getStartYear() {
    return startYear;
  }

  public int getEndYear() {
    return endYear;
  }

  public long getCrc32() {
    return crc32;
  }

  public String getMetadata() {
    return metadata;
  }

  private static int readU16LE(byte[] b, int off) {
    return (b[off] & 0xff) | ((b[off + 1] & 0xff) << 8);
  }

  private static int readU24LE(byte[] b, int off) {
    return (b[off] & 0xff) | ((b[off + 1] & 0xff) << 8) | ((b[off + 2] & 0xff) << 16);
  }

  private static long readU32LE(byte[] b, int off) {
    return (b[off] & 0xffL)
        | ((b[off + 1] & 0xffL) << 8)
        | ((b[off + 2] & 0xffL) << 16)
        | ((b[off + 3] & 0xffL) << 24);
  }

  private int readRaw24(int year) {
    int idx = year - startYear;
    if (idx < 0 || idx >= yearCount) {
      throw new IllegalArgumentException("Year " + year + " out of range");
    }
    return readU24LE(bytes, HEADER_SIZE + idx * LUNAR_ENTRY_SIZE);
  }

  private static LunarDate resolveLunarInYear(int lunarYear, int raw24, int offset) {
    int leapMonth = raw24 & 0x0f;
    int monthMask = (raw24 >>> 4) & 0x1fff;
    int remaining = offset;
    int k = 0;

    for (int m = 1; m <= 12; m++) {
      int regDays = ((monthMask >>> k) & 1) == 1 ? 30 : 29;
      k++;
      if (remaining < regDays) {
        return new LunarDate(lunarYear, m, remaining + 1, false);
      }
      remaining -= regDays;

      if (leapMonth == m) {
        int leapDays = ((monthMask >>> k) & 1) == 1 ? 30 : 29;
        k++;
        if (remaining < leapDays) {
          return new LunarDate(lunarYear, m, remaining + 1, true);
        }
        remaining -= leapDays;
      }
    }
    throw new IllegalArgumentException("Offset " + offset + " exceeds lunar year " + lunarYear);
  }

  private int solarTermDom(int year, int termIndex) {
    int idx = year - startYear;
    int base = solarOffset + idx * SOLAR_TERM_ENTRY_SIZE;
    int b = bytes[base + (termIndex >>> 2)] & 0xff;
    int delta = (b >>> ((termIndex & 3) * 2)) & 0x03;
    return solarBaseDays[termIndex] + delta;
  }

  private int solarTermForDate(int year, int month, int day) {
    int t0 = (month - 1) * 2;
    if (solarTermDom(year, t0) == day) return t0;
    int t1 = t0 + 1;
    if (solarTermDom(year, t1) == day) return t1;
    return NO_SOLAR_TERM;
  }

  public CalendarDate fromGregorian(int year, int month, int day) {
    if (year < startYear || year > endYear) {
      throw new IllegalArgumentException("Year " + year + " out of range");
    }
    LocalDate g = LocalDate.of(year, month, day);
    int currRaw = readRaw24(year);
    int sfOffset = (currRaw >>> 17) & 0x1f;
    LocalDate sf = LocalDate.of(year, 1, 21).plusDays(sfOffset);

    LunarDate lunar;
    if (!g.isBefore(sf)) {
      int offset = (int) ChronoUnit.DAYS.between(sf, g);
      lunar = resolveLunarInYear(year, currRaw, offset);
    } else if (year == startYear) {
      int daysSinceJan1 = (int) ChronoUnit.DAYS.between(minDate, g);
      int remainingFirst = preMonthLen - preDay + 1;
      if (daysSinceJan1 < remainingFirst) {
        lunar = new LunarDate(year - 1, preMonth, preDay + daysSinceJan1, preIsLeap);
      } else {
        lunar = new LunarDate(year - 1, 12, daysSinceJan1 - remainingFirst + 1, false);
      }
    } else {
      int prevRaw = readRaw24(year - 1);
      LocalDate prevSf = LocalDate.of(year - 1, 1, 21).plusDays((prevRaw >>> 17) & 0x1f);
      int offset = (int) ChronoUnit.DAYS.between(prevSf, g);
      lunar = resolveLunarInYear(year - 1, prevRaw, offset);
    }

    int weekday = g.getDayOfWeek().getValue() % 7; // ISO Mon=1..Sun=7 -> Sun=0..Sat=6
    return new CalendarDate(
        g,
        weekday,
        lunar,
        Constants.stemIndex(lunar.year),
        Constants.branchIndex(lunar.year),
        solarTermForDate(year, month, day));
  }

  public CalendarDate fromLunar(int year, int month, int day, boolean isLeapMonth) {
    if (month < 1 || month > 12 || day < 1 || day > 30) {
      throw new IllegalArgumentException("Invalid lunar date");
    }

    LocalDate resolved;
    if (year == startYear - 1) {
      int remainingFirst = preMonthLen - preDay + 1;
      if (month == preMonth && isLeapMonth == preIsLeap) {
        if (day < preDay || day > preMonthLen) {
          throw new IllegalArgumentException("Lunar date outside dataset range");
        }
        resolved = minDate.plusDays(day - preDay);
      } else if (month == 12 && !isLeapMonth && (preMonth != 12 || preIsLeap)) {
        if (day > preNextMonthLen) {
          throw new IllegalArgumentException("Invalid lunar day");
        }
        resolved = minDate.plusDays(remainingFirst + day - 1);
      } else {
        throw new IllegalArgumentException("Lunar date outside dataset range");
      }
    } else if (year >= startYear && year <= endYear) {
      int raw24 = readRaw24(year);
      int leapMonth = raw24 & 0x0f;
      int monthMask = (raw24 >>> 4) & 0x1fff;
      if (isLeapMonth && leapMonth != month) {
        throw new IllegalArgumentException("Lunar year " + year + " has no leap month " + month);
      }

      int offset = 0;
      int k = 0;
      boolean found = false;
      for (int m = 1; m <= 12; m++) {
        int regDays = ((monthMask >>> k) & 1) == 1 ? 30 : 29;
        k++;
        if (m == month && !isLeapMonth) {
          if (day > regDays) throw new IllegalArgumentException("Month has " + regDays + " days");
          offset += day - 1;
          found = true;
          break;
        }
        offset += regDays;

        if (leapMonth == m) {
          int leapDays = ((monthMask >>> k) & 1) == 1 ? 30 : 29;
          k++;
          if (m == month && isLeapMonth) {
            if (day > leapDays) {
              throw new IllegalArgumentException("Leap month has " + leapDays + " days");
            }
            offset += day - 1;
            found = true;
            break;
          }
          offset += leapDays;
        }
      }
      if (!found) throw new IllegalArgumentException("Invalid lunar date");

      LocalDate sf = LocalDate.of(year, 1, 21).plusDays((raw24 >>> 17) & 0x1f);
      resolved = sf.plusDays(offset);
    } else {
      throw new IllegalArgumentException("Lunar year " + year + " out of range");
    }

    if (resolved.isBefore(minDate) || resolved.isAfter(maxDate)) {
      throw new IllegalArgumentException("Resolved date outside dataset range");
    }
    return fromGregorian(resolved.getYear(), resolved.getMonthValue(), resolved.getDayOfMonth());
  }

  public LocalDate solarTermDate(int year, int termIndex) {
    if (year < startYear || year > endYear) {
      throw new IllegalArgumentException("Year " + year + " out of range");
    }
    if (termIndex < 0 || termIndex > 23) {
      throw new IllegalArgumentException("Invalid solar term index " + termIndex);
    }
    return LocalDate.of(year, (termIndex >>> 1) + 1, solarTermDom(year, termIndex));
  }

  public LunarYearInfo lunarYearInfo(int lunarYear) {
    int raw24 = readRaw24(lunarYear);
    int leapMonth = raw24 & 0x0f;
    int monthMask = (raw24 >>> 4) & 0x1fff;
    int count = leapMonth == 0 ? 12 : 13;
    int[] monthDays = new int[count];
    int total = 0;
    for (int k = 0; k < count; k++) {
      int len = ((monthMask >>> k) & 1) == 1 ? 30 : 29;
      monthDays[k] = len;
      total += len;
    }
    LocalDate sf = LocalDate.of(lunarYear, 1, 21).plusDays((raw24 >>> 17) & 0x1f);
    return new LunarYearInfo(
        lunarYear,
        sf,
        leapMonth,
        monthDays,
        total,
        Constants.stemIndex(lunarYear),
        Constants.branchIndex(lunarYear));
  }
}
