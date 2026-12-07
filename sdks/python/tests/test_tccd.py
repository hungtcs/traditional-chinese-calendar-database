from __future__ import annotations

import json
from pathlib import Path
import sys
import unittest

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "sdks/python/src"))

from tccd import CalendarDatabase, get_stem_branch, get_zodiac


class TestPythonSDK(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.vectors = json.loads(
            (REPO_ROOT / "spec/test-vectors.json").read_text("utf-8")
        )
        cls.bin_bytes = (REPO_ROOT / cls.vectors["binary"]["path"]).read_bytes()
        cls.db = CalendarDatabase.from_bytes(cls.bin_bytes)

    def test_metadata_and_corruption(self) -> None:
        self.assertEqual(len(self.bin_bytes), self.vectors["binary"]["size"])
        self.assertEqual(f"0x{self.db.crc32:08x}", self.vectors["binary"]["crc32"])
        self.assertEqual(self.db.start_year, 1901)
        self.assertEqual(self.db.end_year, 2100)

        with self.assertRaises(ValueError):
            CalendarDatabase.from_bytes(b"short")
        bad = bytearray(self.bin_bytes)
        bad[50] ^= 0xFF
        with self.assertRaises(ValueError):
            CalendarDatabase.from_bytes(bad)

    def test_cross_language_vectors(self) -> None:
        for v in self.vectors["dates"]:
            g = v["gregorian"]
            res = self.db.from_gregorian(g["year"], g["month"], g["day"])
            self.assertEqual(res.iso_date, v["date"])
            self.assertEqual(res.weekday, v["weekday"])
            self.assertEqual(res.lunar.year, v["lunar"]["year"])
            self.assertEqual(res.lunar.month, v["lunar"]["month"])
            self.assertEqual(res.lunar.day, v["lunar"]["day"])
            self.assertEqual(res.lunar.is_leap_month, v["lunar"]["isLeapMonth"])
            self.assertEqual(res.solar_term, v["solarTerm"])
            self.assertEqual(get_stem_branch(res.lunar.year), v["stemBranch"])
            self.assertEqual(get_zodiac(res.lunar.year, "zh-Hant"), v["zodiac"])

            back = self.db.from_lunar(
                v["lunar"]["year"],
                v["lunar"]["month"],
                v["lunar"]["day"],
                v["lunar"]["isLeapMonth"],
            )
            self.assertEqual(back, res)

        for y_str, expected_dates in self.vectors["solarTermsByYear"].items():
            terms = self.db.get_solar_terms(int(y_str))
            self.assertEqual([t.gregorian.isoformat() for t in terms], expected_dates)

        for bad in self.vectors["invalidGregorianDates"]:
            with self.assertRaises(ValueError):
                self.db.from_gregorian(bad["year"], bad["month"], bad["day"])

        for bad in self.vectors["invalidLunarDates"]:
            with self.assertRaises(ValueError):
                self.db.from_lunar(
                    bad["year"], bad["month"], bad["day"], bad["isLeapMonth"]
                )

    def test_formatting_and_year_info(self) -> None:
        d = self.db.from_gregorian(2025, 1, 1)
        self.assertEqual(d.lunar.format("zh-Hans"), "甲辰年腊月初二")
        self.assertEqual(d.lunar.format("zh-Hant"), "甲辰年臘月初二")
        info = self.db.get_lunar_year_info(2025)
        self.assertEqual(info.leap_month, 6)
        self.assertEqual(info.total_days, 384)

    def test_full_73049_days_roundtrip(self) -> None:
        ndjson_path = REPO_ROOT / "data/intermediate/days.ndjson"
        count = 0
        with ndjson_path.open("r", encoding="utf-8") as f:
            for line in f:
                rec = json.loads(line)
                y, m, d = map(int, rec["date"].split("-"))
                res = self.db.from_gregorian(y, m, d)
                self.assertEqual(res.weekday, rec["weekday"])
                self.assertEqual(res.lunar.year, rec["lunar"]["year"])
                self.assertEqual(res.lunar.month, rec["lunar"]["month"])
                self.assertEqual(res.lunar.day, rec["lunar"]["day"])
                self.assertEqual(res.lunar.is_leap_month, rec["lunar"]["isLeapMonth"])
                self.assertEqual(res.solar_term, rec["solarTerm"])

                back = self.db.from_lunar(
                    rec["lunar"]["year"],
                    rec["lunar"]["month"],
                    rec["lunar"]["day"],
                    rec["lunar"]["isLeapMonth"],
                )
                self.assertEqual(back.iso_date, rec["date"])
                count += 1
        self.assertEqual(count, 73049)


if __name__ == "__main__":
    unittest.main()
