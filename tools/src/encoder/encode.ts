import type { ParsedDataset } from "../parser/resolve-calendar.js";
import { crc32 } from "./crc32.js";

export const TCCD_MAGIC = "TCCD";
export const TCCD_VERSION = 1;
export const TCCD_FLAG_HAS_METADATA = 0x01;
export const TCCD_HEADER_SIZE = 36;
export const TCCD_FOOTER_SIZE = 4;
export const TCCD_LUNAR_ENTRY_SIZE = 3;
export const TCCD_SOLAR_TERM_ENTRY_SIZE = 6;
export const TCCD_DEFAULT_METADATA =
  "Author: hungtcs | https://github.com/hungtcs/traditional-chinese-calendar-database | MIT";

export interface EncodeBinaryOptions {
  /** Optional UTF-8 metadata / author signature embedded before CRC-32 (sets flags |= 0x01). */
  metadata?: string;
}

const MS_PER_DAY = 86_400_000;

function parseIsoDateParts(iso: string): [number, number, number] {
  const parts = iso.split("-").map(Number);
  return [parts[0]!, parts[1]!, parts[2]!];
}

function diffDaysIso(a: string, b: string): number {
  const [ay, am, ad] = parseIsoDateParts(a);
  const [by, bm, bd] = parseIsoDateParts(b);
  return Math.round(
    (Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / MS_PER_DAY,
  );
}

function encodePreStartLunar(dataset: ParsedDataset): number {
  const startYear = dataset.manifest.range.startYear;
  const firstDay = dataset.days[0];
  if (!firstDay || firstDay.date !== `${startYear}-01-01`) {
    throw new Error(`Dataset must start on ${startYear}-01-01`);
  }

  const preDays = dataset.days.filter(
    (d) =>
      d.date.startsWith(`${startYear}-`) && d.lunar.year === startYear - 1,
  );
  if (preDays.length === 0) {
    throw new Error(
      `Expected days before Spring Festival in ${startYear}, got 0`,
    );
  }

  const firstLunar = firstDay.lunar;
  let firstMonthRemaining = 0;
  let secondMonthDays = 0;

  for (const d of preDays) {
    if (
      d.lunar.month === firstLunar.month &&
      d.lunar.isLeapMonth === firstLunar.isLeapMonth
    ) {
      firstMonthRemaining += 1;
    } else if (d.lunar.month === 12 && !d.lunar.isLeapMonth) {
      secondMonthDays += 1;
    } else {
      throw new Error(
        `Unexpected pre-Spring-Festival lunar month ${d.lunar.month} (leap=${d.lunar.isLeapMonth}) on ${d.date}`,
      );
    }
  }

  const firstMonthTotalDays = firstLunar.day + firstMonthRemaining - 1;
  if (firstMonthTotalDays !== 29 && firstMonthTotalDays !== 30) {
    throw new Error(
      `Invalid starting lunar month length (${firstMonthTotalDays}) on ${firstDay.date}`,
    );
  }

  if (
    secondMonthDays !== 0 &&
    secondMonthDays !== 29 &&
    secondMonthDays !== 30
  ) {
    throw new Error(
      `Invalid second pre-Spring-Festival month length (${secondMonthDays}) in ${startYear}`,
    );
  }

  const preMonth = firstLunar.month; // 1..12 (4 bits)
  const preIsLeap = firstLunar.isLeapMonth ? 1 : 0; // 1 bit
  const preDay = firstLunar.day; // 1..30 (5 bits)
  const preMonthIsBig = firstMonthTotalDays === 30 ? 1 : 0; // 1 bit
  const preNextMonthIsBig = secondMonthDays === 30 ? 1 : 0; // 1 bit

  return (
    (preMonth & 0x0f) |
    (preIsLeap << 4) |
    ((preDay & 0x1f) << 5) |
    (preMonthIsBig << 10) |
    (preNextMonthIsBig << 11)
  );
}

/**
 * Encode a parsed intermediate dataset into the compact TCCD v1 binary format.
 */
export function encodeBinary(
  dataset: ParsedDataset,
  options?: EncodeBinaryOptions,
): Uint8Array {
  const { startYear, endYear } = dataset.manifest.range;
  const yearCount = endYear - startYear + 1;
  if (yearCount < 1) {
    throw new Error(`Invalid year range: ${startYear}..${endYear}`);
  }

  const metadataText = options?.metadata ?? "";
  const hasMetadata = metadataText.length > 0;
  const metaBytes = hasMetadata
    ? new TextEncoder().encode(metadataText)
    : new Uint8Array(0);
  if (metaBytes.length > 0xffff) {
    throw new Error(
      `Metadata too long (${metaBytes.length} bytes), maximum is 65535`,
    );
  }

  const metaSectionSize = hasMetadata ? 2 + metaBytes.length : 0;
  const totalBytes =
    TCCD_HEADER_SIZE +
    yearCount * TCCD_LUNAR_ENTRY_SIZE +
    yearCount * TCCD_SOLAR_TERM_ENTRY_SIZE +
    metaSectionSize +
    TCCD_FOOTER_SIZE;

  const buffer = new Uint8Array(totalBytes);
  const view = new DataView(buffer.buffer);

  // 1. Header: magic, version, flags, startYear, yearCount, preStartLunar
  for (let i = 0; i < 4; i++) {
    buffer[i] = TCCD_MAGIC.charCodeAt(i);
  }
  view.setUint8(4, TCCD_VERSION);
  view.setUint8(5, hasMetadata ? TCCD_FLAG_HAS_METADATA : 0); // flags
  view.setUint16(6, startYear, true);
  view.setUint16(8, yearCount, true);
  view.setUint16(10, encodePreStartLunar(dataset), true);

  // 2. Collect solar terms per year & compute base day-of-month per term (0..23)
  const solarTermDaysByYear = new Map<number, number[]>();
  const minDayByTerm = new Array<number>(24).fill(32);
  const maxDayByTerm = new Array<number>(24).fill(0);

  for (const day of dataset.days) {
    if (day.solarTerm === null) {
      continue;
    }
    const [gYear, gMonth, gDay] = parseIsoDateParts(day.date);
    const expectedMonth = (day.solarTerm >> 1) + 1;
    if (gMonth !== expectedMonth) {
      throw new Error(
        `Solar term ${day.solarTerm} fell in month ${gMonth}, expected month ${expectedMonth} on ${day.date}`,
      );
    }

    let yearTerms = solarTermDaysByYear.get(gYear);
    if (!yearTerms) {
      yearTerms = new Array<number>(24).fill(0);
      solarTermDaysByYear.set(gYear, yearTerms);
    }
    yearTerms[day.solarTerm] = gDay;
    if (gDay < minDayByTerm[day.solarTerm]!) {
      minDayByTerm[day.solarTerm] = gDay;
    }
    if (gDay > maxDayByTerm[day.solarTerm]!) {
      maxDayByTerm[day.solarTerm] = gDay;
    }
  }

  for (let t = 0; t < 24; t++) {
    const minDay = minDayByTerm[t]!;
    const maxDay = maxDayByTerm[t]!;
    if (minDay > 31 || maxDay < 1 || maxDay - minDay > 3) {
      throw new Error(
        `Solar term ${t} day span [${minDay}..${maxDay}] exceeds 2-bit delta limit (max span 4)`,
      );
    }
    view.setUint8(12 + t, minDay);
  }

  // 3. Lunar Years Table (yearCount * 3 bytes)
  const lunarYearMap = new Map(
    dataset.lunarYears.years.map((y) => [y.lunarYear, y]),
  );
  const lunarTableOffset = TCCD_HEADER_SIZE;

  for (let i = 0; i < yearCount; i++) {
    const year = startYear + i;
    const record = lunarYearMap.get(year);
    if (!record || record.springFestival === null) {
      throw new Error(`Missing lunar year record or Spring Festival for ${year}`);
    }

    const sfOffset = diffDaysIso(record.springFestival, `${year}-01-21`);
    if (sfOffset < 0 || sfOffset > 31) {
      throw new Error(
        `Spring Festival offset ${sfOffset} out of 5-bit range [0..31] for ${year}`,
      );
    }

    const leapMonth = record.leapMonth ?? 0;
    if (leapMonth < 0 || leapMonth > 12) {
      throw new Error(`Invalid leapMonth ${leapMonth} for ${year}`);
    }

    let monthMask = 0;
    for (let k = 0; k < record.monthDays.length; k++) {
      const length = record.monthDays[k]!;
      const isTrailingPartialMonth =
        year === endYear && k === record.monthDays.length - 1 && length < 29;
      if (!isTrailingPartialMonth && length !== 29 && length !== 30) {
        throw new Error(
          `Invalid lunar month length ${length} at index ${k} for ${year}`,
        );
      }
      if (length === 30) {
        monthMask |= 1 << k;
      }
    }

    const raw24 =
      (leapMonth & 0x0f) |
      ((monthMask & 0x1fff) << 4) |
      ((sfOffset & 0x1f) << 17);

    const entryOffset = lunarTableOffset + i * TCCD_LUNAR_ENTRY_SIZE;
    buffer[entryOffset] = raw24 & 0xff;
    buffer[entryOffset + 1] = (raw24 >>> 8) & 0xff;
    buffer[entryOffset + 2] = (raw24 >>> 16) & 0xff;
  }

  // 4. Solar Terms Table (yearCount * 6 bytes)
  const solarTableOffset =
    lunarTableOffset + yearCount * TCCD_LUNAR_ENTRY_SIZE;

  for (let i = 0; i < yearCount; i++) {
    const year = startYear + i;
    const yearTerms = solarTermDaysByYear.get(year);
    if (!yearTerms) {
      throw new Error(`Missing solar terms for year ${year}`);
    }

    const yearOffset = solarTableOffset + i * TCCD_SOLAR_TERM_ENTRY_SIZE;
    for (let t = 0; t < 24; t++) {
      const day = yearTerms[t]!;
      if (day === 0) {
        throw new Error(`Missing solar term ${t} in year ${year}`);
      }
      const delta = day - minDayByTerm[t]!;
      if (delta < 0 || delta > 3) {
        throw new Error(
          `Solar term ${t} delta ${delta} out of 2-bit range in year ${year}`,
        );
      }
      const byteIndex = yearOffset + (t >> 2);
      const bitShift = (t & 3) * 2;
      buffer[byteIndex] = buffer[byteIndex]! | (delta << bitShift);
    }
  }

  // 5. Optional Metadata / Author Signature block (covered by CRC-32)
  if (hasMetadata) {
    const metaOffset =
      solarTableOffset + yearCount * TCCD_SOLAR_TERM_ENTRY_SIZE;
    view.setUint16(metaOffset, metaBytes.length, true);
    buffer.set(metaBytes, metaOffset + 2);
  }

  // 6. Footer: CRC-32 over all preceding bytes (including metadata)
  const checksum = crc32(buffer, totalBytes - TCCD_FOOTER_SIZE);
  view.setUint32(totalBytes - TCCD_FOOTER_SIZE, checksum, true);

  return buffer;
}
