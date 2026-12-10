import Foundation

public enum TCCDError: Error, Equatable, Sendable {
    case tooShort
    case badMagic
    case unsupportedVersion(UInt8)
    case unsupportedFlags(UInt8)
    case invalidSize
    case crcMismatch(stored: UInt32, computed: UInt32)
    case outOfRange
    case invalidDate
}

public struct GregorianDate: Equatable, Hashable, Sendable {
    public let year: Int
    public let month: Int
    public let day: Int

    public init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }

    public var iso: String {
        let m = month < 10 ? "0\(month)" : "\(month)"
        let d = day < 10 ? "0\(day)" : "\(day)"
        return "\(year)-\(m)-\(d)"
    }
}

public struct LunarDate: Equatable, Hashable, Sendable {
    public let year: Int
    public let month: Int
    public let day: Int
    public let isLeapMonth: Bool

    public init(year: Int, month: Int, day: Int, isLeapMonth: Bool = false) {
        self.year = year
        self.month = month
        self.day = day
        self.isLeapMonth = isLeapMonth
    }

    public func formatted(locale: Locale = .zhHant) -> String {
        let leap = isLeapMonth ? (locale == .zhHans ? "闰" : "閏") : ""
        return "\(Constants.stemBranch(lunarYear: year))年\(leap)\(Constants.lunarMonthName(month, locale: locale))\(Constants.lunarDayNames[day - 1])"
    }
}

public struct CalendarDate: Equatable, Sendable {
    public let gregorian: GregorianDate
    public let weekday: Int // 0 = Sunday .. 6 = Saturday
    public let lunar: LunarDate
    public let stemIndex: Int
    public let branchIndex: Int
    public let solarTerm: Int?
}

public struct LunarYearInfo: Equatable, Sendable {
    public let lunarYear: Int
    public let springFestival: GregorianDate
    public let leapMonth: Int?
    public let monthDays: [Int]
    public let totalDays: Int
    public let stemIndex: Int
    public let branchIndex: Int
}

public func tccdCRC32(_ bytes: [UInt8], count: Int? = nil) -> UInt32 {
    let limit = count ?? bytes.count
    var crc: UInt32 = 0xffff_ffff
    for i in 0..<limit {
        crc ^= UInt32(bytes[i])
        for _ in 0..<8 {
            let mask = (crc & 1) == 1 ? UInt32(0xffff_ffff) : 0
            crc = (crc >> 1) ^ (0xedb8_8320 & mask)
        }
    }
    return ~crc
}

public struct CalendarDatabase: Sendable {
    private static let flagHasMetadata: UInt8 = 0x01
    private static let headerSize = 36
    private static let footerSize = 4
    private static let lunarEntrySize = 3
    private static let solarTermEntrySize = 6

    public let startYear: Int
    public let endYear: Int
    public let yearCount: Int
    public let crc32: UInt32
    public let metadata: String

    private let bytes: [UInt8]
    private let preMonth: Int
    private let preIsLeap: Bool
    private let preDay: Int
    private let preMonthLen: Int
    private let preNextMonthLen: Int
    private let solarBaseDays: [UInt8]
    private let solarOffset: Int
    private let minEpochDay: Int
    private let maxEpochDay: Int

    /// Open the built-in TCCD v1 calendar database embedded in this package (1901-2100).
    public static func `default`() throws -> CalendarDatabase {
        try CalendarDatabase(bytes: defaultCalendarData)
    }

    public init(bytes: [UInt8]) throws {
        guard bytes.count >= Self.headerSize + Self.footerSize else {
            throw TCCDError.tooShort
        }
        guard bytes[0] == 0x54, bytes[1] == 0x43, bytes[2] == 0x43, bytes[3] == 0x44 else {
            throw TCCDError.badMagic
        }
        guard bytes[4] == 1 else {
            throw TCCDError.unsupportedVersion(bytes[4])
        }
        let flags = bytes[5]
        guard (flags & ~Self.flagHasMetadata) == 0 else {
            throw TCCDError.unsupportedFlags(flags)
        }

        let startYear = Int(UInt16(bytes[6]) | (UInt16(bytes[7]) << 8))
        let yearCount = Int(UInt16(bytes[8]) | (UInt16(bytes[9]) << 8))
        guard yearCount >= 1 else {
            throw TCCDError.invalidSize
        }

        let metaOffset = Self.headerSize + yearCount * (Self.lunarEntrySize + Self.solarTermEntrySize)
        var metadata = ""
        var expectedSize = metaOffset + Self.footerSize
        if (flags & Self.flagHasMetadata) != 0 {
            guard bytes.count >= metaOffset + 2 + Self.footerSize else {
                throw TCCDError.invalidSize
            }
            let metaLen = Int(UInt16(bytes[metaOffset]) | (UInt16(bytes[metaOffset + 1]) << 8))
            expectedSize = metaOffset + 2 + metaLen + Self.footerSize
            guard bytes.count == expectedSize else {
                throw TCCDError.invalidSize
            }
            metadata = String(decoding: bytes[(metaOffset + 2)..<(metaOffset + 2 + metaLen)], as: UTF8.self)
        } else {
            guard bytes.count == expectedSize else {
                throw TCCDError.invalidSize
            }
        }

        let payloadLen = bytes.count - Self.footerSize
        let storedCRC: UInt32 =
            UInt32(bytes[payloadLen]) |
            (UInt32(bytes[payloadLen + 1]) << 8) |
            (UInt32(bytes[payloadLen + 2]) << 16) |
            (UInt32(bytes[payloadLen + 3]) << 24)
        let computedCRC = tccdCRC32(bytes, count: payloadLen)
        guard storedCRC == computedCRC else {
            throw TCCDError.crcMismatch(stored: storedCRC, computed: computedCRC)
        }

        let preRaw = UInt16(bytes[10]) | (UInt16(bytes[11]) << 8)
        self.bytes = bytes
        self.startYear = startYear
        self.yearCount = yearCount
        self.endYear = startYear + yearCount - 1
        self.crc32 = storedCRC
        self.metadata = metadata
        self.preMonth = Int(preRaw & 0x0f)
        self.preIsLeap = ((preRaw >> 4) & 1) == 1
        self.preDay = Int((preRaw >> 5) & 0x1f)
        self.preMonthLen = ((preRaw >> 10) & 1) == 1 ? 30 : 29
        self.preNextMonthLen = ((preRaw >> 11) & 1) == 1 ? 30 : 29
        self.solarBaseDays = Array(bytes[12..<36])
        self.solarOffset = Self.headerSize + yearCount * Self.lunarEntrySize
        self.minEpochDay = Self.daysFromCivil(year: startYear, month: 1, day: 1)
        self.maxEpochDay = Self.daysFromCivil(year: startYear + yearCount - 1, month: 12, day: 31)
    }

    public init(data: Data) throws {
        try self.init(bytes: [UInt8](data))
    }

    private static func isGregorianLeap(_ y: Int) -> Bool {
        (y % 4 == 0) && (y % 100 != 0 || y % 400 == 0)
    }

    private static func daysInGregorianMonth(year y: Int, month m: Int) -> Int {
        let days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        guard (1...12).contains(m) else { return 0 }
        if m == 2 && isGregorianLeap(y) { return 29 }
        return days[m - 1]
    }

    private static func daysFromCivil(year y: Int, month m: Int, day d: Int) -> Int {
        let yr = y - (m <= 2 ? 1 : 0)
        let era = (yr >= 0 ? yr : yr - 399) / 400
        let yoe = yr - era * 400
        let mp = m + (m > 2 ? -3 : 9)
        let doy = (153 * mp + 2) / 5 + d - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146_097 + doe - 719_468
    }

    private static func civilFromDays(_ z: Int) -> GregorianDate {
        let zz = z + 719_468
        let era = (zz >= 0 ? zz : zz - 146_096) / 146_097
        let doe = zz - era * 146_097
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365
        var y = yoe + era * 400
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp + (mp < 10 ? 3 : -9)
        if m <= 2 { y += 1 }
        return GregorianDate(year: y, month: m, day: d)
    }

    private func readLunarEntry(year: Int) throws -> (leapMonth: Int, monthMask: Int, sfEpochDay: Int) {
        let idx = year - startYear
        guard idx >= 0 && idx < yearCount else { throw TCCDError.outOfRange }
        let off = Self.headerSize + idx * Self.lunarEntrySize
        let raw24 = Int(bytes[off]) | (Int(bytes[off + 1]) << 8) | (Int(bytes[off + 2]) << 16)
        let leapMonth = raw24 & 0x0f
        let monthMask = (raw24 >> 4) & 0x1fff
        let sfOffset = (raw24 >> 17) & 0x1f
        let sfEpochDay = Self.daysFromCivil(year: year, month: 1, day: 21) + sfOffset
        return (leapMonth, monthMask, sfEpochDay)
    }

    private static func resolveLunar(year: Int, leapMonth: Int, monthMask: Int, offset: Int) throws -> LunarDate {
        var remaining = offset
        var k = 0
        for m in 1...12 {
            let regDays = ((monthMask >> k) & 1) == 1 ? 30 : 29
            k += 1
            if remaining < regDays {
                return LunarDate(year: year, month: m, day: remaining + 1, isLeapMonth: false)
            }
            remaining -= regDays
            if leapMonth == m {
                let leapDays = ((monthMask >> k) & 1) == 1 ? 30 : 29
                k += 1
                if remaining < leapDays {
                    return LunarDate(year: year, month: m, day: remaining + 1, isLeapMonth: true)
                }
                remaining -= leapDays
            }
        }
        throw TCCDError.outOfRange
    }

    private func solarTermDOM(year: Int, termIndex: Int) -> Int {
        let idx = year - startYear
        let base = solarOffset + idx * Self.solarTermEntrySize
        let b = bytes[base + (termIndex >> 2)]
        let delta = Int((b >> ((termIndex & 3) * 2)) & 0x03)
        return Int(solarBaseDays[termIndex]) + delta
    }

    private func solarTermForDate(year: Int, month: Int, day: Int) -> Int? {
        let t0 = (month - 1) * 2
        if solarTermDOM(year: year, termIndex: t0) == day { return t0 }
        let t1 = t0 + 1
        if solarTermDOM(year: year, termIndex: t1) == day { return t1 }
        return nil
    }

    public func fromGregorian(year: Int, month: Int, day: Int) throws -> CalendarDate {
        guard year >= startYear && year <= endYear else { throw TCCDError.outOfRange }
        let maxDom = Self.daysInGregorianMonth(year: year, month: month)
        guard maxDom > 0 && day >= 1 && day <= maxDom else { throw TCCDError.invalidDate }

        let epochDay = Self.daysFromCivil(year: year, month: month, day: day)
        let curr = try readLunarEntry(year: year)
        let lunar: LunarDate

        if epochDay >= curr.sfEpochDay {
            lunar = try Self.resolveLunar(year: year, leapMonth: curr.leapMonth, monthMask: curr.monthMask, offset: epochDay - curr.sfEpochDay)
        } else if year == startYear {
            let daysSinceJan1 = epochDay - minEpochDay
            let remainingFirst = preMonthLen - preDay + 1
            if daysSinceJan1 < remainingFirst {
                lunar = LunarDate(year: year - 1, month: preMonth, day: preDay + daysSinceJan1, isLeapMonth: preIsLeap)
            } else {
                lunar = LunarDate(year: year - 1, month: 12, day: daysSinceJan1 - remainingFirst + 1, isLeapMonth: false)
            }
        } else {
            let prev = try readLunarEntry(year: year - 1)
            lunar = try Self.resolveLunar(year: year - 1, leapMonth: prev.leapMonth, monthMask: prev.monthMask, offset: epochDay - prev.sfEpochDay)
        }

        let (stem, branch) = Constants.cycleIndices(lunarYear: lunar.year)
        let weekday = ((epochDay + 4) % 7 + 7) % 7
        return CalendarDate(
            gregorian: GregorianDate(year: year, month: month, day: day),
            weekday: weekday,
            lunar: lunar,
            stemIndex: stem,
            branchIndex: branch,
            solarTerm: solarTermForDate(year: year, month: month, day: day)
        )
    }

    public func fromLunar(year: Int, month: Int, day: Int, isLeapMonth: Bool = false) throws -> CalendarDate {
        guard (1...12).contains(month), (1...30).contains(day) else { throw TCCDError.invalidDate }

        let epochDay: Int
        if year == startYear - 1 {
            let remainingFirst = preMonthLen - preDay + 1
            if month == preMonth && isLeapMonth == preIsLeap {
                guard day >= preDay && day <= preMonthLen else { throw TCCDError.outOfRange }
                epochDay = minEpochDay + (day - preDay)
            } else if month == 12 && !isLeapMonth && (preMonth != 12 || preIsLeap) {
                guard day <= preNextMonthLen else { throw TCCDError.invalidDate }
                epochDay = minEpochDay + remainingFirst + day - 1
            } else {
                throw TCCDError.outOfRange
            }
        } else if year >= startYear && year <= endYear {
            let entry = try readLunarEntry(year: year)
            if isLeapMonth && entry.leapMonth != month { throw TCCDError.invalidDate }

            var offset = 0
            var k = 0
            var found = false
            for m in 1...12 {
                let regDays = ((entry.monthMask >> k) & 1) == 1 ? 30 : 29
                k += 1
                if m == month && !isLeapMonth {
                    guard day <= regDays else { throw TCCDError.invalidDate }
                    offset += day - 1
                    found = true
                    break
                }
                offset += regDays
                if entry.leapMonth == m {
                    let leapDays = ((entry.monthMask >> k) & 1) == 1 ? 30 : 29
                    k += 1
                    if m == month && isLeapMonth {
                        guard day <= leapDays else { throw TCCDError.invalidDate }
                        offset += day - 1
                        found = true
                        break
                    }
                    offset += leapDays
                }
            }
            guard found else { throw TCCDError.invalidDate }
            epochDay = entry.sfEpochDay + offset
        } else {
            throw TCCDError.outOfRange
        }

        guard epochDay >= minEpochDay && epochDay <= maxEpochDay else { throw TCCDError.outOfRange }
        let g = Self.civilFromDays(epochDay)
        return try fromGregorian(year: g.year, month: g.month, day: g.day)
    }

    public func solarTermDate(year: Int, termIndex: Int) throws -> GregorianDate {
        guard year >= startYear && year <= endYear else { throw TCCDError.outOfRange }
        guard (0..<24).contains(termIndex) else { throw TCCDError.invalidDate }
        return GregorianDate(year: year, month: (termIndex >> 1) + 1, day: solarTermDOM(year: year, termIndex: termIndex))
    }

    public func lunarYearInfo(lunarYear: Int) throws -> LunarYearInfo {
        let entry = try readLunarEntry(year: lunarYear)
        let count = entry.leapMonth == 0 ? 12 : 13
        var monthDays: [Int] = []
        monthDays.reserveCapacity(count)
        var total = 0
        for k in 0..<count {
            let len = ((entry.monthMask >> k) & 1) == 1 ? 30 : 29
            monthDays.append(len)
            total += len
        }
        let (stem, branch) = Constants.cycleIndices(lunarYear: lunarYear)
        return LunarYearInfo(
            lunarYear: lunarYear,
            springFestival: Self.civilFromDays(entry.sfEpochDay),
            leapMonth: entry.leapMonth == 0 ? nil : entry.leapMonth,
            monthDays: monthDays,
            totalDays: total,
            stemIndex: stem,
            branchIndex: branch
        )
    }
}
