import Foundation
import XCTest
@testable import TCCD

final class TCCDTests: XCTestCase {
    private static var repoRoot: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent() // TCCDTests
            .deletingLastPathComponent() // Tests
            .deletingLastPathComponent() // swift
            .deletingLastPathComponent() // sdks
            .deletingLastPathComponent() // repo root
    }

    func testCRC32AndValidation() throws {
        XCTAssertEqual(tccdCRC32(Array("123456789".utf8)), 0xcbf4_3926)

        let binURL = Self.repoRoot.appendingPathComponent("data/dist/calendar.bin")
        let data = try Data(contentsOf: binURL)
        XCTAssertEqual(data.count, 1930)

        let db = try CalendarDatabase(data: data)
        XCTAssertEqual(db.startYear, 1901)
        XCTAssertEqual(db.endYear, 2100)
        XCTAssertEqual(db.crc32, 0xde5c_52f0)
        XCTAssertTrue(db.metadata.contains("Author: hungtcs"))

        let builtin = try CalendarDatabase.default()
        XCTAssertEqual(builtin.crc32, db.crc32)
        XCTAssertEqual(builtin.metadata, db.metadata)

        var badMeta = [UInt8](data)
        badMeta[badMeta.count - 8] ^= 0x01
        XCTAssertThrowsError(try CalendarDatabase(bytes: badMeta))

        var bad = [UInt8](data)
        bad[100] ^= 0xff
        XCTAssertThrowsError(try CalendarDatabase(bytes: bad))

        let d2025 = try db.fromGregorian(year: 2025, month: 1, day: 1)
        XCTAssertEqual(d2025.lunar.formatted(locale: .zhHans), "甲辰年腊月初二")
        XCTAssertEqual(d2025.lunar.formatted(locale: .zhHant), "甲辰年臘月初二")

        let info = try db.lunarYearInfo(lunarYear: 2025)
        XCTAssertEqual(info.leapMonth, 6)
        XCTAssertEqual(info.totalDays, 384)

        XCTAssertThrowsError(try db.fromGregorian(year: 2100, month: 2, day: 29))
        XCTAssertThrowsError(try db.fromLunar(year: 2025, month: 5, day: 1, isLeapMonth: true))
        XCTAssertThrowsError(try db.fromLunar(year: 2025, month: 2, day: 30, isLeapMonth: false))
    }

    func testFull73049DaysRoundTrip() throws {
        let binData = try Data(contentsOf: Self.repoRoot.appendingPathComponent("data/dist/calendar.bin"))
        let db = try CalendarDatabase(data: binData)

        let ndjsonText = try String(contentsOf: Self.repoRoot.appendingPathComponent("data/intermediate/days.ndjson"), encoding: .utf8)
        struct NDRecord: Decodable {
            struct Lunar: Decodable {
                let year: Int
                let month: Int
                let day: Int
                let isLeapMonth: Bool
            }
            let date: String
            let weekday: Int
            let lunar: Lunar
            let solarTerm: Int?
        }

        let decoder = JSONDecoder()
        var count = 0
        for line in ndjsonText.split(separator: "\n") {
            let rec = try decoder.decode(NDRecord.self, from: Data(line.utf8))
            let parts = rec.date.split(separator: "-").map { Int($0)! }
            let got = try db.fromGregorian(year: parts[0], month: parts[1], day: parts[2])
            XCTAssertEqual(got.weekday, rec.weekday)
            XCTAssertEqual(got.lunar.year, rec.lunar.year)
            XCTAssertEqual(got.lunar.month, rec.lunar.month)
            XCTAssertEqual(got.lunar.day, rec.lunar.day)
            XCTAssertEqual(got.lunar.isLeapMonth, rec.lunar.isLeapMonth)
            XCTAssertEqual(got.solarTerm, rec.solarTerm)

            let back = try db.fromLunar(
                year: rec.lunar.year,
                month: rec.lunar.month,
                day: rec.lunar.day,
                isLeapMonth: rec.lunar.isLeapMonth
            )
            XCTAssertEqual(back.gregorian.iso, rec.date)
            count += 1
        }
        XCTAssertEqual(count, 73049)
    }
}
