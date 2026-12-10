Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
// src/constants.ts
const HEAVENLY_STEMS = [
	"甲",
	"乙",
	"丙",
	"丁",
	"戊",
	"己",
	"庚",
	"辛",
	"壬",
	"癸"
];
const EARTHLY_BRANCHES = [
	"子",
	"丑",
	"寅",
	"卯",
	"辰",
	"巳",
	"午",
	"未",
	"申",
	"酉",
	"戌",
	"亥"
];
const ZODIACS = {
	"zh-Hant": [
		"鼠",
		"牛",
		"虎",
		"兔",
		"龍",
		"蛇",
		"馬",
		"羊",
		"猴",
		"雞",
		"狗",
		"豬"
	],
	"zh-Hans": [
		"鼠",
		"牛",
		"虎",
		"兔",
		"龙",
		"蛇",
		"马",
		"羊",
		"猴",
		"鸡",
		"狗",
		"猪"
	]
};
const SOLAR_TERM_NAMES = {
	"zh-Hant": [
		"小寒",
		"大寒",
		"立春",
		"雨水",
		"驚蟄",
		"春分",
		"清明",
		"穀雨",
		"立夏",
		"小滿",
		"芒種",
		"夏至",
		"小暑",
		"大暑",
		"立秋",
		"處暑",
		"白露",
		"秋分",
		"寒露",
		"霜降",
		"立冬",
		"小雪",
		"大雪",
		"冬至"
	],
	"zh-Hans": [
		"小寒",
		"大寒",
		"立春",
		"雨水",
		"惊蛰",
		"春分",
		"清明",
		"谷雨",
		"立夏",
		"小满",
		"芒种",
		"夏至",
		"小暑",
		"大暑",
		"立秋",
		"处暑",
		"白露",
		"秋分",
		"寒露",
		"霜降",
		"立冬",
		"小雪",
		"大雪",
		"冬至"
	]
};
const WEEKDAY_NAMES = [
	"星期日",
	"星期一",
	"星期二",
	"星期三",
	"星期四",
	"星期五",
	"星期六"
];
const LUNAR_MONTH_NAMES = {
	"zh-Hant": [
		"正月",
		"二月",
		"三月",
		"四月",
		"五月",
		"六月",
		"七月",
		"八月",
		"九月",
		"十月",
		"冬月",
		"臘月"
	],
	"zh-Hans": [
		"正月",
		"二月",
		"三月",
		"四月",
		"五月",
		"六月",
		"七月",
		"八月",
		"九月",
		"十月",
		"冬月",
		"腊月"
	]
};
const LUNAR_DAY_NAMES = [
	"初一",
	"初二",
	"初三",
	"初四",
	"初五",
	"初六",
	"初七",
	"初八",
	"初九",
	"初十",
	"十一",
	"十二",
	"十三",
	"十四",
	"十五",
	"十六",
	"十七",
	"十八",
	"十九",
	"二十",
	"廿一",
	"廿二",
	"廿三",
	"廿四",
	"廿五",
	"廿六",
	"廿七",
	"廿八",
	"廿九",
	"三十"
];
function getCycleIndices(lunarYear) {
	return {
		stemIndex: ((lunarYear - 4) % 10 + 10) % 10,
		branchIndex: ((lunarYear - 4) % 12 + 12) % 12
	};
}
function getStemBranch(lunarYear) {
	const { stemIndex, branchIndex } = getCycleIndices(lunarYear);
	return `${HEAVENLY_STEMS[stemIndex]}${EARTHLY_BRANCHES[branchIndex]}`;
}
function getZodiac(lunarYear, locale = "zh-Hant") {
	const { branchIndex } = getCycleIndices(lunarYear);
	return ZODIACS[locale][branchIndex];
}
function getSolarTermName(index, locale = "zh-Hant") {
	return SOLAR_TERM_NAMES[locale][index];
}
function getWeekdayName(weekday) {
	return WEEKDAY_NAMES[weekday];
}
function getLunarMonthName(month, locale = "zh-Hant") {
	return LUNAR_MONTH_NAMES[locale][month - 1];
}
function formatLunarDate(lunar, locale = "zh-Hant") {
	const leapPrefix = lunar.isLeapMonth ? locale === "zh-Hant" ? "閏" : "闰" : "";
	const monthName = getLunarMonthName(lunar.month, locale);
	const dayName = LUNAR_DAY_NAMES[lunar.day - 1];
	return `${getStemBranch(lunar.year)}年${leapPrefix}${monthName}${dayName}`;
}
// src/data.ts
const CALENDAR_DATA_BASE64 = "VENDRAEBbQfIAGsJBBMDEgQTBBMEFAQUBhYGFgYWBxYGFQYVIHU6UOokpWQRsGQ0sKkcZFUJoFYukLUYInUDIHUoVrITULI4sKQgtUoL0CowsFYakrYEkNoqJ9kXIOk8UNIk1aQPYKU0YCseVFsHQG0ukOoYIukFIOkoZtISsFI2cKUgZSsLoLUwQG0ck+wGkHQqN2kVMKk6sFIktqUM0KoyoFYeVLUJQLoukLQYMqkDUKko11IRYFM20KogpVoNIFswUNoao9QHoNQsWKkUcKk4YFUkVqsOUK0yIG0eVOoIUOouoGQYc8kAsKkmp1UToFY2kLYgJXUNILUyULIatGQFsKQquEoV0Co40FYilrYOkNo0INkeVNIJUNIu2qQZYKU8YCsmVlsQUG02kOogJekNIOkyYNIcY6UEcKUoaE0VoDU6UG0ilWwPkHQ0MGketFIHsFIssKUWolUDoFYmV7URQLo4kLQiNakLUKkw0FIa1KoEUKsoqVoVIF06UNokptQPoNQ0UMke5FIJYFUsUKsWIlsDIG0oVuoQUHI2sGQgdckKsMouoFUaY60EkLYqK3UVILU6ULIktqQPsKQysEoctVUG0FosoLYWIrUDINkoV9ITUNI2UKUg1UoLYEswUFsYo9oEkOwqKOkXIOk6YNIkZqUOcKUyYFUcVG0GUHUskHQYM+kAMGkmt1IRsFI2sKUepVULoFYwULYapHQFoLQqWKkVUKk60FIi1qoMUKsyoFoeVLoGUNosoNQYU8kDYMkm55QRYFU2UKsgJVsLIG0wUOoapOQGsGgoeMkSsEo4sFUiZq0MoLYyIHUeVHIJULQssKgWskkBsEomWpqqpqpqaqq6qqqqqq+7uquqq1qmZaZaWpqqpqpqaqqqqqqqqq+7uquqq1qmZaZaWpqqpqpqaqqqqqqqqq+7uquqq1qmZaZaVpqqpqpqWpqqqqqqqq66qquqqlqmZZZWVpqmpqZaWpqqqqpqqq66qquqqlqmZZZWVlqmpqZaWpqqqqpqaqq6qquqqlqmZZZWVlqmpqZaWpqqpqpqaqq6qqqqqlpmZVZVVlqmZaZaWpqqpqpqaqq6qqqqqlpmZVZVVlqmZaZaWpqqpqpqaqqqqqqqqlpmZVZVVlqmZaZaWpqqpqpqaqqqqqqqqlpmZVZVVlqmZaZaWpqqpqpqaqqqqqqqqlplZVZVVlqmZZZWVpqqpqZqWpqqqqqqqlllVVZVVVqmZZZWVlqmpqZqWpqqqqqqqlllVVZVVVqmZZZWVlqmpqZaWpqqpqpqqlVlVVZVVVqmZZZWVlqmZaZaWpqqpqpqalVlVVVVVVpmZVZVVlqmZaZaWpqqpqpqalVlVVVVVVpmZVZVVlqmZaZaWpqqpqpqalVVVVVVVVpmZVZVVlqmZaZaWpqqpqpqalVVVVVVVVplZVZVVlqmZaZaWpqqpqZqakVVVVVVVVplVVZVVlqmZZZaWpqmpqZqakVVVVVVVVplVVZVVlqmZZZWVlqmpqZqWkVVUVVVVVllVVZVVVqmZZZWVlqmpaZaWkVVUVUVVVVlVVVVVVpmZZZWVlqmZaZaWkVVUVUVFVVlVVVVVVpmZVZVVlqmZaZaWkVVUVUVFVVVVVVVVVpmZVZVVlqmZaZaWkVVUVUVFVVVVVVVVVpmZVZVVlqmZaZaWkVVUVUVFVVVVVVVVVplVVZVVlqmZaZaWkVVUVEVFUVVVVVVVVplVVZVVlqmZZZaWkVRUVEVFUVVUVVVVVplVVZVVlqmZZZWVgVRUVEVBUVVUVVVVVllVVZVVVpmZZZWVgVREFEVBUVVUVUVVVVlVVVVVVpmZZZWVgVREFEFBUVVUVUVFVVVVVVVVVpmZVZVVgVREFEFBUVVUVUVFVVVVVVVVVpmZVZVVgVREFEFBUVVUVUVFVVVVVVVVVplVVZVVgVREFEFBUVVUVUVFVVVVVVVVVplVVZVVgVREFEFBUVRUVEVFUVVVVVVVVplVVZVVgVREEEFBQVRUVEVFUVVUVVVVVplVVZVVgUREEEBAQVREFEVBUVVUVVVVVVlVVVVVQUREEEBAQVREFEVBUVVUVVVVVVVVVVVVQUREEEBAQVREFEFBUVVUVUVVVVVVVVVVQUREAEAAQVREFEFBUVVUVUVFVVVVVVVVQUREAEAAQVREFEFBUVVUVUVFVVVVVVVVQUQAAEAAQVREFEFBUVRUVEVFVVVVVVVVQUQAAEAAQVREEEFBUVRUVEVFUVVUVVVVQUQAAEAAQVREEEFBQVRUFEVFUVVUVVVVQUQAAEAAQUREEEBBQVREFEVBUVVUVVVVQAQAAAAAAUREEEBAQVREFEVBUVVUVVVVQAAAAAAAAUREEEBAQVREFEFBUVVUVUVVQAAAAAAAAUREAEAAQVREFEFBUVVUVUVFQAAAAAAAAURAAEAAQVREFEFBUVVUVUVFVVVVVVVWABBdXRob3I6IGh1bmd0Y3MgfCBodHRwczovL2dpdGh1Yi5jb20vaHVuZ3Rjcy90cmFkaXRpb25hbC1jaGluZXNlLWNhbGVuZGFyLWRhdGFiYXNlIHwgTUlU8FJc3g==";
function decodeBase64(b64) {
	const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	let pad = 0;
	if (b64.endsWith("==")) pad = 2;
	else if (b64.endsWith("=")) pad = 1;
	const outLen = (b64.length * 3 >> 2) - pad;
	const out = new Uint8Array(outLen);
	let o = 0;
	for (let i = 0; i < b64.length; i += 4) {
		const c0 = alphabet.indexOf(b64[i]);
		const c1 = alphabet.indexOf(b64[i + 1]);
		const c2 = b64[i + 2] === "=" ? 0 : alphabet.indexOf(b64[i + 2]);
		const c3 = b64[i + 3] === "=" ? 0 : alphabet.indexOf(b64[i + 3]);
		const triple = c0 << 18 | c1 << 12 | c2 << 6 | c3;
		if (o < outLen) out[o++] = triple >>> 16 & 255;
		if (o < outLen) out[o++] = triple >>> 8 & 255;
		if (o < outLen) out[o++] = triple & 255;
	}
	return out;
}
/** Built-in TCCD v1 calendar binary data (1901-2100, 1930 bytes). */
const CALENDAR_DATA = decodeBase64(CALENDAR_DATA_BASE64);
// src/crc32.ts
const CRC32_TABLE = /* @__PURE__ */ new Uint32Array(256);
for (let i = 0; i < 256; i++) {
	let c = i;
	for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
	CRC32_TABLE[i] = c >>> 0;
}
function crc32(data, length = data.length) {
	let crc = 0xffffffff;
	for (let i = 0; i < length; i++) crc = CRC32_TABLE[(crc ^ data[i]) & 255] ^ crc >>> 8;
	return (crc ^ 0xffffffff) >>> 0;
}
// src/database.ts
const TCCD_MAGIC = "TCCD";
const TCCD_VERSION = 1;
const FLAG_HAS_METADATA = 1;
const HEADER_SIZE = 36;
const FOOTER_SIZE = 4;
const LUNAR_ENTRY_SIZE = 3;
const SOLAR_TERM_ENTRY_SIZE = 6;
const MS_PER_DAY = 864e5;
function pad2(n) {
	return n < 10 ? `0${n}` : String(n);
}
function formatIso(year, month, day) {
	return `${year}-${pad2(month)}-${pad2(day)}`;
}
function utcMsToGregorian(utcMs) {
	const dt = new Date(utcMs);
	return {
		year: dt.getUTCFullYear(),
		month: dt.getUTCMonth() + 1,
		day: dt.getUTCDate()
	};
}
/**
* Zero-dependency universal reader for TCCD v1 compact binary calendar data.
* Works identically in browsers, Node.js, Deno, Bun, and edge runtimes.
*/
var CalendarDatabase = class CalendarDatabase {
	range;
	crc32;
	metadata;
	bytes;
	startYear;
	endYear;
	yearCount;
	preStartLunar;
	solarTermBaseDays;
	lunarTableOffset;
	solarTableOffset;
	minUtcMs;
	maxUtcMs;
	constructor(bytes) {
		if (bytes.length < 40) throw new Error(`Invalid TCCD buffer: too short (${bytes.length} bytes, minimum 40)`);
		const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
		if (magic !== TCCD_MAGIC) throw new Error(`Invalid TCCD magic "${magic}", expected "${TCCD_MAGIC}"`);
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		const version = view.getUint8(4);
		if (version !== TCCD_VERSION) throw new Error(`Unsupported TCCD version ${version}, expected ${TCCD_VERSION}`);
		const flags = view.getUint8(5);
		if ((flags & -2) !== 0) throw new Error(`Unsupported TCCD flags 0x${flags.toString(16)}`);
		const startYear = view.getUint16(6, true);
		const yearCount = view.getUint16(8, true);
		if (yearCount < 1) throw new Error(`Invalid TCCD yearCount: ${yearCount}`);
		const metaOffset = HEADER_SIZE + yearCount * 9;
		let metadata = "";
		let expectedLength = metaOffset + FOOTER_SIZE;
		if ((flags & FLAG_HAS_METADATA) !== 0) {
			if (bytes.length < metaOffset + 2 + FOOTER_SIZE) throw new Error(`Invalid TCCD buffer: too short (${bytes.length} bytes) for metadata header`);
			const metaLen = view.getUint16(metaOffset, true);
			expectedLength = metaOffset + 2 + metaLen + FOOTER_SIZE;
			if (bytes.length !== expectedLength) throw new Error(`Invalid TCCD file length ${bytes.length}, expected ${expectedLength}`);
			metadata = new TextDecoder().decode(bytes.subarray(metaOffset + 2, metaOffset + 2 + metaLen));
		} else if (bytes.length !== expectedLength) throw new Error(`Invalid TCCD file length ${bytes.length}, expected ${expectedLength}`);
		const storedCrc = view.getUint32(bytes.length - FOOTER_SIZE, true);
		const computedCrc = crc32(bytes, bytes.length - FOOTER_SIZE);
		if (storedCrc !== computedCrc) throw new Error(`TCCD CRC-32 mismatch: stored 0x${storedCrc.toString(16)}, computed 0x${computedCrc.toString(16)}`);
		const preRaw = view.getUint16(10, true);
		this.preStartLunar = {
			month: preRaw & 15,
			isLeapMonth: (preRaw >>> 4 & 1) === 1,
			day: preRaw >>> 5 & 31,
			monthLength: (preRaw >>> 10 & 1) === 1 ? 30 : 29,
			nextMonthLength: (preRaw >>> 11 & 1) === 1 ? 30 : 29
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
			endDate: `${this.endYear}-12-31`
		};
	}
	static defaultInstance = null;
	/**
	* Open the built-in TCCD v1 calendar database embedded in this SDK (1901-2100).
	*/
	static default() {
		if (!CalendarDatabase.defaultInstance) CalendarDatabase.defaultInstance = new CalendarDatabase(CALENDAR_DATA);
		return CalendarDatabase.defaultInstance;
	}
	/**
	* Create a CalendarDatabase from raw TCCD v1 bytes (Uint8Array or ArrayBuffer).
	*/
	static fromBytes(input) {
		const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
		return new CalendarDatabase(bytes);
	}
	/**
	* Fetch and load a TCCD v1 binary file from a URL (browser or Node 18+).
	*/
	static async load(url, init) {
		const response = await fetch(url, init);
		if (!response.ok) throw new Error(`Failed to load calendar binary from ${String(url)}: HTTP ${response.status}`);
		const buffer = await response.arrayBuffer();
		return CalendarDatabase.fromBytes(buffer);
	}
	getLunarEntry(year) {
		const idx = year - this.startYear;
		if (idx < 0 || idx >= this.yearCount) throw new RangeError(`Year ${year} is out of range [${this.startYear}..${this.endYear}]`);
		const off = this.lunarTableOffset + idx * LUNAR_ENTRY_SIZE;
		const raw24 = this.bytes[off] | this.bytes[off + 1] << 8 | this.bytes[off + 2] << 16;
		const leapMonth = raw24 & 15;
		const monthMask = raw24 >>> 4 & 8191;
		const sfOffset = raw24 >>> 17 & 31;
		return {
			lunarYear: year,
			leapMonth,
			monthMask,
			sfOffset,
			springFestivalUtcMs: Date.UTC(year, 0, 21 + sfOffset)
		};
	}
	resolveLunarWithinYear(entry, dayOffset) {
		let remaining = dayOffset;
		let k = 0;
		for (let m = 1; m <= 12; m++) {
			const regDays = (entry.monthMask >>> k & 1) === 1 ? 30 : 29;
			k += 1;
			if (remaining < regDays) return {
				year: entry.lunarYear,
				month: m,
				day: remaining + 1,
				isLeapMonth: false
			};
			remaining -= regDays;
			if (entry.leapMonth === m) {
				const leapDays = (entry.monthMask >>> k & 1) === 1 ? 30 : 29;
				k += 1;
				if (remaining < leapDays) return {
					year: entry.lunarYear,
					month: m,
					day: remaining + 1,
					isLeapMonth: true
				};
				remaining -= leapDays;
			}
		}
		throw new RangeError(`Day offset ${dayOffset} exceeds lunar year ${entry.lunarYear}`);
	}
	getSolarTermDayOfMonth(year, termIndex) {
		const idx = year - this.startYear;
		if (idx < 0 || idx >= this.yearCount) throw new RangeError(`Year ${year} is out of range [${this.startYear}..${this.endYear}]`);
		const byteIndex = this.solarTableOffset + idx * SOLAR_TERM_ENTRY_SIZE + (termIndex >> 2);
		const bitShift = (termIndex & 3) * 2;
		const delta = this.bytes[byteIndex] >>> bitShift & 3;
		return this.solarTermBaseDays[termIndex] + delta;
	}
	getSolarTermForDate(year, month, day) {
		const t0 = (month - 1) * 2;
		if (this.getSolarTermDayOfMonth(year, t0) === day) return t0;
		const t1 = t0 + 1;
		if (this.getSolarTermDayOfMonth(year, t1) === day) return t1;
		return null;
	}
	/**
	* Look up complete calendar information for a Gregorian date `(year, month, day)`.
	*/
	fromGregorian(year, month, day) {
		if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) throw new RangeError(`Gregorian date components must be integers: ${year}-${month}-${day}`);
		const utcMs = Date.UTC(year, month - 1, day);
		const dt = new Date(utcMs);
		if (dt.getUTCFullYear() !== year || dt.getUTCMonth() + 1 !== month || dt.getUTCDate() !== day) throw new RangeError(`Invalid Gregorian date: ${year}-${month}-${day}`);
		const currentEntry = this.getLunarEntry(year);
		let lunar;
		if (utcMs >= currentEntry.springFestivalUtcMs) {
			const offset = Math.round((utcMs - currentEntry.springFestivalUtcMs) / MS_PER_DAY);
			lunar = this.resolveLunarWithinYear(currentEntry, offset);
		} else if (year === this.startYear) {
			const daysSinceJan1 = Math.round((utcMs - this.minUtcMs) / MS_PER_DAY);
			const pre = this.preStartLunar;
			const remainingInFirst = pre.monthLength - pre.day + 1;
			if (daysSinceJan1 < remainingInFirst) lunar = {
				year: year - 1,
				month: pre.month,
				day: pre.day + daysSinceJan1,
				isLeapMonth: pre.isLeapMonth
			};
			else lunar = {
				year: year - 1,
				month: 12,
				day: daysSinceJan1 - remainingInFirst + 1,
				isLeapMonth: false
			};
		} else {
			const prevEntry = this.getLunarEntry(year - 1);
			const offset = Math.round((utcMs - prevEntry.springFestivalUtcMs) / MS_PER_DAY);
			lunar = this.resolveLunarWithinYear(prevEntry, offset);
		}
		const { stemIndex, branchIndex } = getCycleIndices(lunar.year);
		return {
			date: formatIso(year, month, day),
			gregorian: {
				year,
				month,
				day
			},
			weekday: dt.getUTCDay(),
			lunar,
			stemIndex,
			branchIndex,
			solarTerm: this.getSolarTermForDate(year, month, day)
		};
	}
	/**
	* Look up calendar information from a JavaScript `Date` instance.
	* Uses local date components by default; pass `useUtc = true` for UTC components.
	*/
	fromDate(date, useUtc = false) {
		if (Number.isNaN(date.getTime())) throw new RangeError("Invalid Date instance");
		return useUtc ? this.fromGregorian(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()) : this.fromGregorian(date.getFullYear(), date.getMonth() + 1, date.getDate());
	}
	/**
	* Reverse-lookup a Gregorian date and full calendar info from a lunar date.
	*/
	fromLunar(year, month, day, isLeapMonth = false) {
		if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 30) throw new RangeError(`Invalid lunar date: ${year}-${month}-${day} (leap=${isLeapMonth})`);
		let utcMs;
		if (year === this.startYear - 1) {
			const pre = this.preStartLunar;
			const remainingInFirst = pre.monthLength - pre.day + 1;
			if (month === pre.month && isLeapMonth === pre.isLeapMonth) {
				if (day < pre.day || day > pre.monthLength) throw new RangeError(`Lunar date ${year}-${month}-${day} (leap=${isLeapMonth}) is outside dataset range`);
				utcMs = this.minUtcMs + (day - pre.day) * MS_PER_DAY;
			} else if (month === 12 && !isLeapMonth && (pre.month !== 12 || pre.isLeapMonth)) {
				if (day > pre.nextMonthLength) throw new RangeError(`Lunar month ${year}-12 has ${pre.nextMonthLength} days, got day ${day}`);
				utcMs = this.minUtcMs + (remainingInFirst + day - 1) * MS_PER_DAY;
			} else throw new RangeError(`Lunar date ${year}-${month}-${day} (leap=${isLeapMonth}) is outside dataset range`);
		} else if (year >= this.startYear && year <= this.endYear) {
			const entry = this.getLunarEntry(year);
			if (isLeapMonth && entry.leapMonth !== month) throw new RangeError(`Lunar year ${year} does not have leap month ${month}`);
			let offset = 0;
			let k = 0;
			let found = false;
			for (let m = 1; m <= 12; m++) {
				const regDays = (entry.monthMask >>> k & 1) === 1 ? 30 : 29;
				k += 1;
				if (m === month && !isLeapMonth) {
					if (day > regDays) throw new RangeError(`Lunar month ${year}-${month} has ${regDays} days, got day ${day}`);
					offset += day - 1;
					found = true;
					break;
				}
				offset += regDays;
				if (entry.leapMonth === m) {
					const leapDays = (entry.monthMask >>> k & 1) === 1 ? 30 : 29;
					k += 1;
					if (m === month && isLeapMonth) {
						if (day > leapDays) throw new RangeError(`Lunar leap month ${year}-${month} has ${leapDays} days, got day ${day}`);
						offset += day - 1;
						found = true;
						break;
					}
					offset += leapDays;
				}
			}
			if (!found) throw new RangeError(`Invalid lunar date: ${year}-${month}-${day} (leap=${isLeapMonth})`);
			utcMs = entry.springFestivalUtcMs + offset * MS_PER_DAY;
		} else throw new RangeError(`Lunar year ${year} is out of range [${this.startYear - 1}..${this.endYear}]`);
		if (utcMs < this.minUtcMs || utcMs > this.maxUtcMs) throw new RangeError(`Lunar date ${year}-${month}-${day} (leap=${isLeapMonth}) falls outside dataset Gregorian range [${this.range.startDate}..${this.range.endDate}]`);
		const g = utcMsToGregorian(utcMs);
		return this.fromGregorian(g.year, g.month, g.day);
	}
	/**
	* Get the Gregorian date of a specific solar term (`0..23`) in a Gregorian year.
	*/
	getSolarTermDate(year, term) {
		if (!Number.isInteger(term) || term < 0 || term > 23) throw new RangeError(`Solar term index must be 0..23, got ${term}`);
		return {
			year,
			month: (term >> 1) + 1,
			day: this.getSolarTermDayOfMonth(year, term)
		};
	}
	/**
	* Get all 24 solar terms (`0..23`) and their Gregorian dates for a given year.
	*/
	getSolarTerms(year) {
		const result = [];
		for (let t = 0; t < 24; t++) {
			const index = t;
			const gregorian = this.getSolarTermDate(year, index);
			result.push({
				index,
				date: formatIso(gregorian.year, gregorian.month, gregorian.day),
				gregorian
			});
		}
		return result;
	}
	/**
	* Get structural summary for a lunar year (`startYear .. endYear`).
	*/
	getLunarYearInfo(lunarYear) {
		const entry = this.getLunarEntry(lunarYear);
		const monthCount = entry.leapMonth === 0 ? 12 : 13;
		const monthDays = [];
		let totalDays = 0;
		for (let k = 0; k < monthCount; k++) {
			const len = (entry.monthMask >>> k & 1) === 1 ? 30 : 29;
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
			branchIndex
		};
	}
};
exports.CALENDAR_DATA = CALENDAR_DATA;
exports.CalendarDatabase = CalendarDatabase;
exports.EARTHLY_BRANCHES = EARTHLY_BRANCHES;
exports.HEAVENLY_STEMS = HEAVENLY_STEMS;
exports.LUNAR_DAY_NAMES = LUNAR_DAY_NAMES;
exports.LUNAR_MONTH_NAMES = LUNAR_MONTH_NAMES;
exports.SOLAR_TERM_NAMES = SOLAR_TERM_NAMES;
exports.WEEKDAY_NAMES = WEEKDAY_NAMES;
exports.ZODIACS = ZODIACS;
exports.formatLunarDate = formatLunarDate;
exports.getCycleIndices = getCycleIndices;
exports.getLunarMonthName = getLunarMonthName;
exports.getSolarTermName = getSolarTermName;
exports.getStemBranch = getStemBranch;
exports.getWeekdayName = getWeekdayName;
exports.getZodiac = getZodiac;

//# sourceMappingURL=index.cjs.map