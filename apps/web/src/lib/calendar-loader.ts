import calendarBinUrl from "@data/dist/calendar.bin?url";
import { CalendarDatabase } from "traditional-chinese-calendar-database";

export interface LoadedCalendar {
  db: CalendarDatabase;
  bytes: Uint8Array;
  fetchMs: number;
  parseMs: number;
  url: string;
}

export interface BinaryYearInspection {
  year: number;
  yearIndex: number;
  lunarOffset: number;
  lunarBytesHex: string[];
  raw24Hex: string;
  leapMonth: number;
  monthMaskBits: string;
  sfOffset: number;
  solarOffset: number;
  solarBytesHex: string[];
  solarBaseDays: number[];
}

export async function loadCalendarData(): Promise<LoadedCalendar> {
  const t0 = performance.now();
  const response = await fetch(calendarBinUrl);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while loading calendar.bin`);
  }
  const buffer = await response.arrayBuffer();
  const t1 = performance.now();

  const bytes = new Uint8Array(buffer);
  const db = CalendarDatabase.fromBytes(bytes);
  const t2 = performance.now();

  return {
    db,
    bytes,
    fetchMs: t1 - t0,
    parseMs: t2 - t1,
    url: calendarBinUrl,
  };
}

export function inspectYearBinary(
  bytes: Uint8Array,
  year: number,
  startYear: number,
  yearCount: number,
): BinaryYearInspection {
  const yearIndex = year - startYear;
  const lunarOffset = 36 + yearIndex * 3;
  const b0 = bytes[lunarOffset]!;
  const b1 = bytes[lunarOffset + 1]!;
  const b2 = bytes[lunarOffset + 2]!;
  const raw24 = b0 | (b1 << 8) | (b2 << 16);

  const solarOffset = 36 + yearCount * 3 + yearIndex * 6;
  const solarBytesHex = Array.from(
    bytes.subarray(solarOffset, solarOffset + 6),
    (b) => b.toString(16).padStart(2, "0"),
  );

  return {
    year,
    yearIndex,
    lunarOffset,
    lunarBytesHex: [b0, b1, b2].map((b) => b.toString(16).padStart(2, "0")),
    raw24Hex: `0x${raw24.toString(16).padStart(6, "0")}`,
    leapMonth: raw24 & 0x0f,
    monthMaskBits: ((raw24 >>> 4) & 0x1fff).toString(2).padStart(13, "0"),
    sfOffset: (raw24 >>> 17) & 0x1f,
    solarOffset,
    solarBytesHex,
    solarBaseDays: Array.from(bytes.subarray(12, 36)),
  };
}
