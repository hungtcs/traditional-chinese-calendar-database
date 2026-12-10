import type {
  CalendarDayRecord,
  LunarDate,
  SolarTermIndex,
  Weekday,
} from "../schema/index.js";
import { crc32 } from "./crc32.js";
import {
  TCCD_FLAG_HAS_METADATA,
  TCCD_FOOTER_SIZE,
  TCCD_HEADER_SIZE,
  TCCD_LUNAR_ENTRY_SIZE,
  TCCD_MAGIC,
  TCCD_SOLAR_TERM_ENTRY_SIZE,
  TCCD_VERSION,
} from "./encode.js";

const MS_PER_DAY = 86_400_000;

export interface DecodedPreStartLunar {
  month: number;
  isLeapMonth: boolean;
  day: number;
  monthLength: 29 | 30;
  nextMonthLength: 29 | 30;
}

export interface DecodedBinaryHeader {
  version: number;
  flags: number;
  startYear: number;
  endYear: number;
  yearCount: number;
  preStartLunar: DecodedPreStartLunar;
  solarTermBaseDays: number[];
  metadata: string;
  crc32: number;
}

export interface DecodedLunarYearEntry {
  lunarYear: number;
  leapMonth: number;
  monthMask: number;
  sfOffset: number;
  springFestivalUtcMs: number;
}

export class ReferenceBinaryReader {
  readonly header: DecodedBinaryHeader;
  private readonly bytes: Uint8Array;
  private readonly lunarTableOffset: number;
  private readonly solarTableOffset: number;

  constructor(bytes: Uint8Array) {
    if (bytes.length < TCCD_HEADER_SIZE + TCCD_FOOTER_SIZE) {
      throw new Error(
        `Buffer too short (${bytes.length} bytes), minimum is ${TCCD_HEADER_SIZE + TCCD_FOOTER_SIZE}`,
      );
    }

    const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
    if (magic !== TCCD_MAGIC) {
      throw new Error(`Invalid magic "${magic}", expected "${TCCD_MAGIC}"`);
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const version = view.getUint8(4);
    if (version !== TCCD_VERSION) {
      throw new Error(`Unsupported version ${version}, expected ${TCCD_VERSION}`);
    }

    const flags = view.getUint8(5);
    if ((flags & ~TCCD_FLAG_HAS_METADATA) !== 0) {
      throw new Error(`Unsupported flags 0x${flags.toString(16)}`);
    }

    const startYear = view.getUint16(6, true);
    const yearCount = view.getUint16(8, true);
    if (yearCount < 1) {
      throw new Error(`Invalid yearCount ${yearCount}`);
    }

    const metaOffset =
      TCCD_HEADER_SIZE +
      yearCount * (TCCD_LUNAR_ENTRY_SIZE + TCCD_SOLAR_TERM_ENTRY_SIZE);
    let metadata = "";
    let expectedSize = metaOffset + TCCD_FOOTER_SIZE;

    if ((flags & TCCD_FLAG_HAS_METADATA) !== 0) {
      if (bytes.length < metaOffset + 2 + TCCD_FOOTER_SIZE) {
        throw new Error(
          `Buffer too short (${bytes.length} bytes) for metadata header`,
        );
      }
      const metaLen = view.getUint16(metaOffset, true);
      expectedSize = metaOffset + 2 + metaLen + TCCD_FOOTER_SIZE;
      if (bytes.length !== expectedSize) {
        throw new Error(
          `Invalid file size ${bytes.length}, expected ${expectedSize} for ${yearCount} years + ${metaLen}B metadata`,
        );
      }
      metadata = new TextDecoder().decode(
        bytes.subarray(metaOffset + 2, metaOffset + 2 + metaLen),
      );
    } else if (bytes.length !== expectedSize) {
      throw new Error(
        `Invalid file size ${bytes.length}, expected ${expectedSize} for ${yearCount} years`,
      );
    }

    const storedCrc = view.getUint32(bytes.length - TCCD_FOOTER_SIZE, true);
    const computedCrc = crc32(bytes, bytes.length - TCCD_FOOTER_SIZE);
    if (storedCrc !== computedCrc) {
      throw new Error(
        `CRC-32 mismatch: stored 0x${storedCrc.toString(16)}, computed 0x${computedCrc.toString(16)}`,
      );
    }

    const preRaw = view.getUint16(10, true);
    const preStartLunar: DecodedPreStartLunar = {
      month: preRaw & 0x0f,
      isLeapMonth: ((preRaw >>> 4) & 1) === 1,
      day: (preRaw >>> 5) & 0x1f,
      monthLength: ((preRaw >>> 10) & 1) === 1 ? 30 : 29,
      nextMonthLength: ((preRaw >>> 11) & 1) === 1 ? 30 : 29,
    };

    const solarTermBaseDays: number[] = [];
    for (let t = 0; t < 24; t++) {
      solarTermBaseDays.push(view.getUint8(12 + t));
    }

    this.bytes = bytes;
    this.lunarTableOffset = TCCD_HEADER_SIZE;
    this.solarTableOffset =
      TCCD_HEADER_SIZE + yearCount * TCCD_LUNAR_ENTRY_SIZE;
    this.header = {
      version,
      flags,
      startYear,
      endYear: startYear + yearCount - 1,
      yearCount,
      preStartLunar,
      solarTermBaseDays,
      metadata,
      crc32: storedCrc,
    };
  }

  getLunarYearEntry(year: number): DecodedLunarYearEntry {
    const idx = year - this.header.startYear;
    if (idx < 0 || idx >= this.header.yearCount) {
      throw new RangeError(
        `Year ${year} out of range [${this.header.startYear}..${this.header.endYear}]`,
      );
    }

    const off = this.lunarTableOffset + idx * TCCD_LUNAR_ENTRY_SIZE;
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

  getSolarTermDay(year: number, termIndex: SolarTermIndex): number {
    const idx = year - this.header.startYear;
    if (idx < 0 || idx >= this.header.yearCount) {
      throw new RangeError(
        `Year ${year} out of range [${this.header.startYear}..${this.header.endYear}]`,
      );
    }
    const base = this.solarTableOffset + idx * TCCD_SOLAR_TERM_ENTRY_SIZE;
    const byteIndex = base + (termIndex >> 2);
    const bitShift = (termIndex & 3) * 2;
    const delta = (this.bytes[byteIndex]! >>> bitShift) & 0x03;
    return this.header.solarTermBaseDays[termIndex]! + delta;
  }

  getSolarTermForDate(
    year: number,
    month: number,
    day: number,
  ): SolarTermIndex | null {
    const t0 = ((month - 1) * 2) as SolarTermIndex;
    if (this.getSolarTermDay(year, t0) === day) {
      return t0;
    }
    const t1 = (t0 + 1) as SolarTermIndex;
    if (this.getSolarTermDay(year, t1) === day) {
      return t1;
    }
    return null;
  }

  private resolveLunarWithinYear(
    entry: DecodedLunarYearEntry,
    dayOffsetFromSpringFestival: number,
  ): LunarDate {
    let remaining = dayOffsetFromSpringFestival;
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

    throw new Error(
      `Day offset ${dayOffsetFromSpringFestival} exceeded lunar year ${entry.lunarYear}`,
    );
  }

  lookupDate(year: number, month: number, day: number): CalendarDayRecord {
    const utcMs = Date.UTC(year, month - 1, day);
    const dt = new Date(utcMs);
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() + 1 !== month ||
      dt.getUTCDate() !== day
    ) {
      throw new RangeError(`Invalid Gregorian date ${year}-${month}-${day}`);
    }

    const currentEntry = this.getLunarYearEntry(year);
    let lunar: LunarDate;

    if (utcMs >= currentEntry.springFestivalUtcMs) {
      const offset = Math.round(
        (utcMs - currentEntry.springFestivalUtcMs) / MS_PER_DAY,
      );
      lunar = this.resolveLunarWithinYear(currentEntry, offset);
    } else if (year === this.header.startYear) {
      const daysSinceJan1 = Math.round(
        (utcMs - Date.UTC(year, 0, 1)) / MS_PER_DAY,
      );
      const pre = this.header.preStartLunar;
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
      const prevEntry = this.getLunarYearEntry(year - 1);
      const offset = Math.round(
        (utcMs - prevEntry.springFestivalUtcMs) / MS_PER_DAY,
      );
      lunar = this.resolveLunarWithinYear(prevEntry, offset);
    }

    const mm = month < 10 ? `0${month}` : String(month);
    const dd = day < 10 ? `0${day}` : String(day);

    return {
      date: `${year}-${mm}-${dd}`,
      weekday: dt.getUTCDay() as Weekday,
      lunar,
      solarTerm: this.getSolarTermForDate(year, month, day),
    };
  }

  expandAllDays(): CalendarDayRecord[] {
    const result: CalendarDayRecord[] = [];
    const startMs = Date.UTC(this.header.startYear, 0, 1);
    const endMs = Date.UTC(this.header.endYear, 11, 31);

    for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
      const dt = new Date(ms);
      result.push(
        this.lookupDate(
          dt.getUTCFullYear(),
          dt.getUTCMonth() + 1,
          dt.getUTCDate(),
        ),
      );
    }
    return result;
  }
}
