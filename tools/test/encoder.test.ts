import { describe, expect, it } from "vitest";
import {
  DEFAULT_PATHS,
  ReferenceBinaryReader,
  crc32,
  encodeBinary,
  parseRawDirectory,
} from "../src/index.js";

describe("CRC-32 (IEEE 802.3)", () => {
  it("matches the standard check value for '123456789'", () => {
    const input = new TextEncoder().encode("123456789");
    expect(crc32(input)).toBe(0xcbf43926);
  });
});

describe("TCCD v1 binary encoder & decoder", async () => {
  const fullDataset = await parseRawDirectory(DEFAULT_PATHS.rawDir);
  const fullBinary = encodeBinary(fullDataset);

  it("encodes 200 years (1901-2100) into exactly 1,840 bytes with valid header", () => {
    expect(fullBinary.length).toBe(1840);

    const reader = new ReferenceBinaryReader(fullBinary);
    expect(reader.header.version).toBe(1);
    expect(reader.header.flags).toBe(0);
    expect(reader.header.startYear).toBe(1901);
    expect(reader.header.endYear).toBe(2100);
    expect(reader.header.yearCount).toBe(200);
    expect(reader.header.preStartLunar).toEqual({
      month: 11,
      isLeapMonth: false,
      day: 11,
      monthLength: 29,
      nextMonthLength: 30,
    });
    expect(reader.header.solarTermBaseDays).toHaveLength(24);
  });

  it("round-trips all 73,049 days (1901-01-01 .. 2100-12-31) with 100% accuracy", () => {
    const reader = new ReferenceBinaryReader(fullBinary);
    const decoded = reader.expandAllDays();
    expect(decoded).toEqual(fullDataset.days);
  });

  it("supports arbitrary sub-ranges including 2034 (Jan 1 in leap month 11)", async () => {
    for (const range of [
      { startYear: 2025, endYear: 2025 },
      { startYear: 2034, endYear: 2035 },
      { startYear: 2050, endYear: 2052 },
    ]) {
      const sub = await parseRawDirectory(DEFAULT_PATHS.rawDir, range);
      const bin = encodeBinary(sub);
      const yearCount = range.endYear - range.startYear + 1;
      expect(bin.length).toBe(40 + yearCount * 9);

      const reader = new ReferenceBinaryReader(bin);
      expect(reader.expandAllDays()).toEqual(sub.days);
    }
  });

  it("rejects corrupted buffers, bad magic, bad version, and out-of-range queries", () => {
    expect(() => new ReferenceBinaryReader(new Uint8Array(10))).toThrow(
      /Buffer too short/,
    );

    const badMagic = new Uint8Array(fullBinary);
    badMagic[0] = 0x00;
    expect(() => new ReferenceBinaryReader(badMagic)).toThrow(/Invalid magic/);

    const badVersion = new Uint8Array(fullBinary);
    badVersion[4] = 99;
    expect(() => new ReferenceBinaryReader(badVersion)).toThrow(
      /Unsupported version/,
    );

    const bitFlip = new Uint8Array(fullBinary);
    bitFlip[100] = bitFlip[100]! ^ 0x01;
    expect(() => new ReferenceBinaryReader(bitFlip)).toThrow(/CRC-32 mismatch/);

    const reader = new ReferenceBinaryReader(fullBinary);
    expect(() => reader.lookupDate(1900, 12, 31)).toThrow(RangeError);
    expect(() => reader.lookupDate(2101, 1, 1)).toThrow(RangeError);
    expect(() => reader.lookupDate(2025, 2, 29)).toThrow(RangeError);
  });
});
