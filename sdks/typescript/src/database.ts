import { getCycleIndices } from "./constants.js";
import { crc32 } from "./crc32.js";
import { CALENDAR_DATA } from "./data.js";
import type {
  CalendarDate,
  CalendarRange,
  GregorianDate,
  LunarDate,
  LunarYearInfo,
  SolarTermDate,
  SolarTermIndex,
  Weekday,
} from "./types.js";

const TCCD_MAGIC = "TCCD";
const TCCD_VERSION = 1;
const FLAG_HAS_METADATA = 0x01;
const HEADER_SIZE = 36;
const FOOTER_SIZE = 4;
const LUNAR_ENTRY_SIZE = 3;
const SOLAR_TERM_ENTRY_SIZE = 6;
const MS_PER_DAY = 86_400_000;

interface PreStartLunar {
  month: number;
  isLeapMonth: boolean;
  day: number;
  monthLength: 29 | 30;
  nextMonthLength: 29 | 30;
}

interface RawLunarYearEntry {
  lunarYear: number;
  leapMonth: number;
  monthMask: number;
  sfOffset: number;
  springFestivalUtcMs: number;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatIso(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function utcMsToGregorian(utcMs: number): GregorianDate {
  const dt = new Date(utcMs);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

/**
 * Zero-dependency universal reader for TCCD v1 compact binary calendar data.
 * Works identically in browsers, Node.js, Deno, Bun, and edge runtimes.
 */
export class CalendarDatabase {
  readonly range: CalendarRange;
  readonly crc32: number;
  readonly metadata: string;

  private readonly bytes: Uint8Array;
  private readonly startYear: number;
  private readonly endYear: number;
  private readonly yearCount: number;
  private readonly preStartLunar: PreStartLunar;
  private readonly solarTermBaseDays: Uint8Array;
  private readonly lunarTableOffset: number;
  private readonly solarTableOffset: number;
  private readonly minUtcMs: number;
  private readonly maxUtcMs: number;

  private constructor(bytes: Uint8Array) {
    if (bytes.length < HEADER_SIZE + FOOTER_SIZE) {
      throw new Error(
        `Invalid TCCD buffer: too short (${bytes.length} bytes, minimum ${HEADER_SIZE + FOOTER_SIZE})`,
      );
    }

    const magic = String.fromCharCode(
      bytes[0]!,
      bytes[1]!,
      bytes[2]!,
      bytes[3]!,
    );
    if (magic !== TCCD_MAGIC) {
      throw new Error(`Invalid TCCD magic "${magic}", expected "${TCCD_MAGIC}"`);
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const version = view.getUint8(4);
    if (version !== TCCD_VERSION) {
      throw new Error(
        `Unsupported TCCD version ${version}, expected ${TCCD_VERSION}`,
      );
    }

    const flags = view.getUint8(5);
    if ((flags & ~FLAG_HAS_METADATA) !== 0) {
      throw new Error(`Unsupported TCCD flags 0x${flags.toString(16)}`);
    }

    const startYear = view.getUint16(6, true);
    const yearCount = view.getUint16(8, true);
    if (yearCount < 1) {
      throw new Error(`Invalid TCCD yearCount: ${yearCount}`);
    }

    const metaOffset =
      HEADER_SIZE + yearCount * (LUNAR_ENTRY_SIZE + SOLAR_TERM_ENTRY_SIZE);
    let metadata = "";
    let expectedLength = metaOffset + FOOTER_SIZE;

    if ((flags & FLAG_HAS_METADATA) !== 0) {
      if (bytes.length < metaOffset + 2 + FOOTER_SIZE) {
        throw new Error(
          `Invalid TCCD buffer: too short (${bytes.length} bytes) for metadata header`,
        );
      }
      const metaLen = view.getUint16(metaOffset, true);
      expectedLength = metaOffset + 2 + metaLen + FOOTER_SIZE;
      if (bytes.length !== expectedLength) {
        throw new Error(
          `Invalid TCCD file length ${bytes.length}, expected ${expectedLength}`,
        );
      }
      metadata = new TextDecoder().decode(
        bytes.subarray(metaOffset + 2, metaOffset + 2 + metaLen),
      );
    } else if (bytes.length !== expectedLength) {
      throw new Error(
        `Invalid TCCD file length ${bytes.length}, expected ${expectedLength}`,
      );
    }

    const storedCrc = view.getUint32(bytes.length - FOOTER_SIZE, true);
    const computedCrc = crc32(bytes, bytes.length - FOOTER_SIZE);
    if (storedCrc !== computedCrc) {
      throw new Error(
        `TCCD CRC-32 mismatch: stored 0x${storedCrc.toString(16)}, computed 0x${computedCrc.toString(16)}`,
      );
    }

    const preRaw = view.getUint16(10, true);
    this.preStartLunar = {
      month: preRaw & 0x0f,
      isLeapMonth: ((preRaw >>> 4) & 1) === 1,
      day: (preRaw >>> 5) & 0x1f,
      monthLength: ((preRaw >>> 10) & 1) === 1 ? 30 : 29,
      nextMonthLength: ((preRaw >>> 11) & 1) === 1 ? 30 : 29,
    };

    this.bytes = bytes;
    this.startYear = startYear;
    this.yearCount = yearCount;
    this.endYear = startYear + yearCount - 1;
    this.solarTermBaseDays = bytes.subarray(12, 36);
    this.lunarTableOffset = HEADER_SIZE;
    this.solarTableOffset = HEADER_SIZE + yearCount * LUNAR_ENTRY_SIZE;
    this.crc32 = storedCrc;
    this.metadata = metadata;
    this.minUtcMs = Date.UTC(this.startYear, 0, 1);
    this.maxUtcMs = Date.UTC(this.endYear, 11, 31);
    this.range = {
      startYear: this.startYear,
      endYear: this.endYear,
      startDate: `${this.startYear}-01-01`,
      endDate: `${this.endYear}-12-31`,
    };
  }

  private static defaultInstance: CalendarDatabase | null = null;

  /**
   * Open the built-in TCCD v1 calendar database embedded in this SDK (1901-2100).
   */
  static default(): CalendarDatabase {
    if (!CalendarDatabase.defaultInstance) {
      CalendarDatabase.defaultInstance = new CalendarDatabase(CALENDAR_DATA);
    }
    return CalendarDatabase.defaultInstance;
  }

  /**
   * Create a CalendarDatabase from raw TCCD v1 bytes (Uint8Array or ArrayBuffer).
   */
  static fromBytes(input: Uint8Array | ArrayBuffer): CalendarDatabase {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    return new CalendarDatabase(bytes);
  }

  /**
   * Fetch and load a TCCD v1 binary file from a URL (browser or Node 18+).
   */
  static async load(
    url: string | URL,
    init?: RequestInit,
  ): Promise<CalendarDatabase> {
    const response = await fetch(url, init);
    if (!response.ok) {
      throw new Error(
        `Failed to load calendar binary from ${String(url)}: HTTP ${response.status}`,
      );
    }
    const buffer = await response.arrayBuffer();
    return CalendarDatabase.fromBytes(buffer);
  }

  private getLunarEntry(year: number): RawLunarYearEntry {
    const idx = year - this.startYear;
    if (idx < 0 || idx >= this.yearCount) {
      throw new RangeError(
        `Year ${year} is out of range [${this.startYear}..${this.endYear}]`,
      );
    }

    const off = this.lunarTableOffset + idx * LUNAR_ENTRY_SIZE;
    const raw24 =
      this.bytes[off]! |
      (this.bytes[off + 1]! << 8) |
      (this.bytes[off + 2]! << 16);

    const leapMonth = raw24 & 0x0f;
    const monthMask = (raw24 >>> 4) & 0x1fff;
    const sfOffset = (raw24 >>> 17) & 0x1f;
    const springFestivalUtcMs = Date.UTC(year, 0, 21 + sfOffset);

    return {
      lunarYear: year,
      leapMonth,
      monthMask,
      sfOffset,
      springFestivalUtcMs,
    };
  }

  private resolveLunarWithinYear(
    entry: RawLunarYearEntry,
    dayOffset: number,
  ): LunarDate {
    let remaining = dayOffset;
    let k = 0;

    for (let m = 1; m <= 12; m++) {
      const regDays = ((entry.monthMask >>> k) & 1) === 1 ? 30 : 29;
      k += 1;
      if (remaining < regDays) {
        return {
          year: entry.lunarYear,
          month: m,
          day: remaining + 1,
          isLeapMonth: false,
        };
      }
      remaining -= regDays;

      if (entry.leapMonth === m) {
        const leapDays = ((entry.monthMask >>> k) & 1) === 1 ? 30 : 29;
        k += 1;
        if (remaining < leapDays) {
          return {
            year: entry.lunarYear,
            month: m,
            day: remaining + 1,
            isLeapMonth: true,
          };
        }
        remaining -= leapDays;
      }
    }

    throw new RangeError(
      `Day offset ${dayOffset} exceeds lunar year ${entry.lunarYear}`,
    );
  }

  private getSolarTermDayOfMonth(year: number, termIndex: SolarTermIndex): number {
    const idx = year - this.startYear;
    if (idx < 0 || idx >= this.yearCount) {
      throw new RangeError(
        `Year ${year} is out of range [${this.startYear}..${this.endYear}]`,
      );
    }

    const base = this.solarTableOffset + idx * SOLAR_TERM_ENTRY_SIZE;
    const byteIndex = base + (termIndex >> 2);
    const bitShift = (termIndex & 3) * 2;
    const delta = (this.bytes[byteIndex]! >>> bitShift) & 0x03;
    return this.solarTermBaseDays[termIndex]! + delta;
  }

  private getSolarTermForDate(
    year: number,
    month: number,
    day: number,
  ): SolarTermIndex | null {
    const t0 = ((month - 1) * 2) as SolarTermIndex;
    if (this.getSolarTermDayOfMonth(year, t0) === day) {
      return t0;
    }
    const t1 = (t0 + 1) as SolarTermIndex;
    if (this.getSolarTermDayOfMonth(year, t1) === day) {
      return t1;
    }
    return null;
  }

  /**
   * Look up complete calendar information for a Gregorian date `(year, month, day)`.
   */
  fromGregorian(year: number, month: number, day: number): CalendarDate {
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day)
    ) {
      throw new RangeError(
        `Gregorian date components must be integers: ${year}-${month}-${day}`,
      );
    }

    const utcMs = Date.UTC(year, month - 1, day);
    const dt = new Date(utcMs);
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() + 1 !== month ||
      dt.getUTCDate() !== day
    ) {
      throw new RangeError(`Invalid Gregorian date: ${year}-${month}-${day}`);
    }

    const currentEntry = this.getLunarEntry(year);
    let lunar: LunarDate;

    if (utcMs >= currentEntry.springFestivalUtcMs) {
      const offset = Math.round(
        (utcMs - currentEntry.springFestivalUtcMs) / MS_PER_DAY,
      );
      lunar = this.resolveLunarWithinYear(currentEntry, offset);
    } else if (year === this.startYear) {
      const daysSinceJan1 = Math.round((utcMs - this.minUtcMs) / MS_PER_DAY);
      const pre = this.preStartLunar;
      const remainingInFirst = pre.monthLength - pre.day + 1;
      if (daysSinceJan1 < remainingInFirst) {
        lunar = {
          year: year - 1,
          month: pre.month,
          day: pre.day + daysSinceJan1,
          isLeapMonth: pre.isLeapMonth,
        };
      } else {
        lunar = {
          year: year - 1,
          month: 12,
          day: daysSinceJan1 - remainingInFirst + 1,
          isLeapMonth: false,
        };
      }
    } else {
      const prevEntry = this.getLunarEntry(year - 1);
      const offset = Math.round(
        (utcMs - prevEntry.springFestivalUtcMs) / MS_PER_DAY,
      );
      lunar = this.resolveLunarWithinYear(prevEntry, offset);
    }

    const { stemIndex, branchIndex } = getCycleIndices(lunar.year);

    return {
      date: formatIso(year, month, day),
      gregorian: { year, month, day },
      weekday: dt.getUTCDay() as Weekday,
      lunar,
      stemIndex,
      branchIndex,
      solarTerm: this.getSolarTermForDate(year, month, day),
    };
  }

  /**
   * Look up calendar information from a JavaScript `Date` instance.
   * Uses local date components by default; pass `useUtc = true` for UTC components.
   */
  fromDate(date: Date, useUtc = false): CalendarDate {
    if (Number.isNaN(date.getTime())) {
      throw new RangeError("Invalid Date instance");
    }
    return useUtc
      ? this.fromGregorian(
          date.getUTCFullYear(),
          date.getUTCMonth() + 1,
          date.getUTCDate(),
        )
      : this.fromGregorian(
          date.getFullYear(),
          date.getMonth() + 1,
          date.getDate(),
        );
  }

  /**
   * Reverse-lookup a Gregorian date and full calendar info from a lunar date.
   */
  fromLunar(
    year: number,
    month: number,
    day: number,
    isLeapMonth = false,
  ): CalendarDate {
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 30
    ) {
      throw new RangeError(
        `Invalid lunar date: ${year}-${month}-${day} (leap=${isLeapMonth})`,
      );
    }

    let utcMs: number;

    if (year === this.startYear - 1) {
      const pre = this.preStartLunar;
      const remainingInFirst = pre.monthLength - pre.day + 1;

      if (month === pre.month && isLeapMonth === pre.isLeapMonth) {
        if (day < pre.day || day > pre.monthLength) {
          throw new RangeError(
            `Lunar date ${year}-${month}-${day} (leap=${isLeapMonth}) is outside dataset range`,
          );
        }
        utcMs = this.minUtcMs + (day - pre.day) * MS_PER_DAY;
      } else if (
        month === 12 &&
        !isLeapMonth &&
        (pre.month !== 12 || pre.isLeapMonth)
      ) {
        if (day > pre.nextMonthLength) {
          throw new RangeError(
            `Lunar month ${year}-12 has ${pre.nextMonthLength} days, got day ${day}`,
          );
        }
        utcMs = this.minUtcMs + (remainingInFirst + day - 1) * MS_PER_DAY;
      } else {
        throw new RangeError(
          `Lunar date ${year}-${month}-${day} (leap=${isLeapMonth}) is outside dataset range`,
        );
      }
    } else if (year >= this.startYear && year <= this.endYear) {
      const entry = this.getLunarEntry(year);
      if (isLeapMonth && entry.leapMonth !== month) {
        throw new RangeError(
          `Lunar year ${year} does not have leap month ${month}`,
        );
      }

      let offset = 0;
      let k = 0;
      let found = false;

      for (let m = 1; m <= 12; m++) {
        const regDays = ((entry.monthMask >>> k) & 1) === 1 ? 30 : 29;
        k += 1;
        if (m === month && !isLeapMonth) {
          if (day > regDays) {
            throw new RangeError(
              `Lunar month ${year}-${month} has ${regDays} days, got day ${day}`,
            );
          }
          offset += day - 1;
          found = true;
          break;
        }
        offset += regDays;

        if (entry.leapMonth === m) {
          const leapDays = ((entry.monthMask >>> k) & 1) === 1 ? 30 : 29;
          k += 1;
          if (m === month && isLeapMonth) {
            if (day > leapDays) {
              throw new RangeError(
                `Lunar leap month ${year}-${month} has ${leapDays} days, got day ${day}`,
              );
            }
            offset += day - 1;
            found = true;
            break;
          }
          offset += leapDays;
        }
      }

      if (!found) {
        throw new RangeError(
          `Invalid lunar date: ${year}-${month}-${day} (leap=${isLeapMonth})`,
        );
      }

      utcMs = entry.springFestivalUtcMs + offset * MS_PER_DAY;
    } else {
      throw new RangeError(
        `Lunar year ${year} is out of range [${this.startYear - 1}..${this.endYear}]`,
      );
    }

    if (utcMs < this.minUtcMs || utcMs > this.maxUtcMs) {
      throw new RangeError(
        `Lunar date ${year}-${month}-${day} (leap=${isLeapMonth}) falls outside dataset Gregorian range [${this.range.startDate}..${this.range.endDate}]`,
      );
    }

    const g = utcMsToGregorian(utcMs);
    return this.fromGregorian(g.year, g.month, g.day);
  }

  /**
   * Get the Gregorian date of a specific solar term (`0..23`) in a Gregorian year.
   */
  getSolarTermDate(year: number, term: SolarTermIndex): GregorianDate {
    if (!Number.isInteger(term) || term < 0 || term > 23) {
      throw new RangeError(`Solar term index must be 0..23, got ${term}`);
    }
    const month = (term >> 1) + 1;
    const day = this.getSolarTermDayOfMonth(year, term);
    return { year, month, day };
  }

  /**
   * Get all 24 solar terms (`0..23`) and their Gregorian dates for a given year.
   */
  getSolarTerms(year: number): SolarTermDate[] {
    const result: SolarTermDate[] = [];
    for (let t = 0; t < 24; t++) {
      const index = t as SolarTermIndex;
      const gregorian = this.getSolarTermDate(year, index);
      result.push({
        index,
        date: formatIso(gregorian.year, gregorian.month, gregorian.day),
        gregorian,
      });
    }
    return result;
  }

  /**
   * Get structural summary for a lunar year (`startYear .. endYear`).
   */
  getLunarYearInfo(lunarYear: number): LunarYearInfo {
    const entry = this.getLunarEntry(lunarYear);
    const monthCount = entry.leapMonth === 0 ? 12 : 13;
    const monthDays: number[] = [];
    let totalDays = 0;

    for (let k = 0; k < monthCount; k++) {
      const len = ((entry.monthMask >>> k) & 1) === 1 ? 30 : 29;
      monthDays.push(len);
      totalDays += len;
    }

    const sf = utcMsToGregorian(entry.springFestivalUtcMs);
    const { stemIndex, branchIndex } = getCycleIndices(lunarYear);

    return {
      lunarYear,
      springFestival: formatIso(sf.year, sf.month, sf.day),
      springFestivalGregorian: sf,
      leapMonth: entry.leapMonth === 0 ? null : entry.leapMonth,
      monthDays,
      totalDays,
      stemIndex,
      branchIndex,
    };
  }
}
