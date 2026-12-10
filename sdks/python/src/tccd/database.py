from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
import struct
import zlib

from ._data import CALENDAR_DATA
from .constants import (
    LUNAR_DAY_NAMES,
    Locale,
    get_cycle_indices,
    get_lunar_month_name,
    get_stem_branch,
)

TCCD_MAGIC = b"TCCD"
TCCD_VERSION = 1
FLAG_HAS_METADATA = 0x01
HEADER_SIZE = 36
FOOTER_SIZE = 4
LUNAR_ENTRY_SIZE = 3
SOLAR_TERM_ENTRY_SIZE = 6


@dataclass(frozen=True)
class LunarDate:
    year: int
    month: int
    day: int
    is_leap_month: bool = False

    def format(self, locale: Locale = "zh-Hant") -> str:
        leap = ("閏" if locale == "zh-Hant" else "闰") if self.is_leap_month else ""
        month_name = get_lunar_month_name(self.month, locale)
        day_name = LUNAR_DAY_NAMES[self.day - 1]
        return f"{get_stem_branch(self.year)}年{leap}{month_name}{day_name}"


@dataclass(frozen=True)
class CalendarDate:
    gregorian: date
    weekday: int  # 0 = Sunday .. 6 = Saturday
    lunar: LunarDate
    stem_index: int
    branch_index: int
    solar_term: int | None

    @property
    def iso_date(self) -> str:
        return self.gregorian.isoformat()


@dataclass(frozen=True)
class SolarTermDate:
    index: int
    gregorian: date


@dataclass(frozen=True)
class LunarYearInfo:
    lunar_year: int
    spring_festival: date
    leap_month: int | None
    month_days: tuple[int, ...]
    total_days: int
    stem_index: int
    branch_index: int


class CalendarDatabase:
    """Zero-dependency reader for TCCD v1 compact binary calendar data."""

    def __init__(self, data: bytes | bytearray | memoryview) -> None:
        buf = bytes(data)
        if len(buf) < HEADER_SIZE + FOOTER_SIZE:
            raise ValueError(
                f"Buffer too short ({len(buf)} bytes, minimum {HEADER_SIZE + FOOTER_SIZE})"
            )
        if buf[:4] != TCCD_MAGIC:
            raise ValueError(f"Invalid magic {buf[:4]!r}, expected {TCCD_MAGIC!r}")

        version, flags, start_year, year_count, pre_raw = struct.unpack_from(
            "<BBHHH", buf, 4
        )
        if version != TCCD_VERSION:
            raise ValueError(f"Unsupported version {version}, expected {TCCD_VERSION}")
        if (flags & ~FLAG_HAS_METADATA) != 0:
            raise ValueError(f"Unsupported flags 0x{flags:02x}")
        if year_count < 1:
            raise ValueError(f"Invalid year_count {year_count}")

        meta_offset = HEADER_SIZE + year_count * (
            LUNAR_ENTRY_SIZE + SOLAR_TERM_ENTRY_SIZE
        )
        metadata = ""
        expected_size = meta_offset + FOOTER_SIZE

        if (flags & FLAG_HAS_METADATA) != 0:
            if len(buf) < meta_offset + 2 + FOOTER_SIZE:
                raise ValueError(
                    f"Buffer too short ({len(buf)} bytes) for metadata header"
                )
            (meta_len,) = struct.unpack_from("<H", buf, meta_offset)
            expected_size = meta_offset + 2 + meta_len + FOOTER_SIZE
            if len(buf) != expected_size:
                raise ValueError(
                    f"Invalid file size {len(buf)}, expected {expected_size}"
                )
            metadata = buf[meta_offset + 2 : meta_offset + 2 + meta_len].decode("utf-8")
        elif len(buf) != expected_size:
            raise ValueError(
                f"Invalid file size {len(buf)}, expected {expected_size}"
            )

        (stored_crc,) = struct.unpack_from("<I", buf, len(buf) - FOOTER_SIZE)
        computed_crc = zlib.crc32(buf[:-FOOTER_SIZE]) & 0xFFFFFFFF
        if stored_crc != computed_crc:
            raise ValueError(
                f"CRC-32 mismatch: stored 0x{stored_crc:08x}, computed 0x{computed_crc:08x}"
            )

        self._buf = buf
        self.start_year: int = start_year
        self.year_count: int = year_count
        self.end_year: int = start_year + year_count - 1
        self.crc32: int = stored_crc
        self.metadata: str = metadata
        self._pre_month: int = pre_raw & 0x0F
        self._pre_is_leap: bool = ((pre_raw >> 4) & 1) == 1
        self._pre_day: int = (pre_raw >> 5) & 0x1F
        self._pre_month_len: int = 30 if ((pre_raw >> 10) & 1) == 1 else 29
        self._pre_next_month_len: int = 30 if ((pre_raw >> 11) & 1) == 1 else 29
        self._solar_base_days: tuple[int, ...] = tuple(buf[12:36])
        self._lunar_offset: int = HEADER_SIZE
        self._solar_offset: int = HEADER_SIZE + year_count * LUNAR_ENTRY_SIZE
        self._min_date: date = date(self.start_year, 1, 1)
        self._max_date: date = date(self.end_year, 12, 31)

    _default_instance: CalendarDatabase | None = None

    @classmethod
    def default(cls) -> CalendarDatabase:
        """Open the built-in TCCD v1 calendar database embedded in this SDK (1901-2100)."""
        if cls._default_instance is None:
            cls._default_instance = cls(CALENDAR_DATA)
        return cls._default_instance

    @classmethod
    def from_bytes(cls, data: bytes | bytearray | memoryview) -> CalendarDatabase:
        return cls(data)

    @classmethod
    def from_file(cls, path: str | Path) -> CalendarDatabase:
        return cls(Path(path).read_bytes())

    def _read_lunar_entry(self, year: int) -> tuple[int, int, date]:
        idx = year - self.start_year
        if idx < 0 or idx >= self.year_count:
            raise ValueError(
                f"Year {year} out of range [{self.start_year}..{self.end_year}]"
            )
        off = self._lunar_offset + idx * LUNAR_ENTRY_SIZE
        raw24 = (
            self._buf[off]
            | (self._buf[off + 1] << 8)
            | (self._buf[off + 2] << 16)
        )
        leap_month = raw24 & 0x0F
        month_mask = (raw24 >> 4) & 0x1FFF
        sf_offset = (raw24 >> 17) & 0x1F
        sf_date = date(year, 1, 21) + timedelta(days=sf_offset)
        return leap_month, month_mask, sf_date

    @staticmethod
    def _resolve_lunar_in_year(
        lunar_year: int, leap_month: int, month_mask: int, day_offset: int
    ) -> LunarDate:
        remaining = day_offset
        k = 0
        for m in range(1, 13):
            reg_days = 30 if ((month_mask >> k) & 1) else 29
            k += 1
            if remaining < reg_days:
                return LunarDate(lunar_year, m, remaining + 1, False)
            remaining -= reg_days
            if leap_month == m:
                leap_days = 30 if ((month_mask >> k) & 1) else 29
                k += 1
                if remaining < leap_days:
                    return LunarDate(lunar_year, m, remaining + 1, True)
                remaining -= leap_days
        raise ValueError(f"Day offset {day_offset} exceeds lunar year {lunar_year}")

    def _solar_term_dom(self, year: int, term_index: int) -> int:
        idx = year - self.start_year
        if idx < 0 or idx >= self.year_count:
            raise ValueError(
                f"Year {year} out of range [{self.start_year}..{self.end_year}]"
            )
        base = self._solar_offset + idx * SOLAR_TERM_ENTRY_SIZE
        byte_val = self._buf[base + (term_index >> 2)]
        delta = (byte_val >> ((term_index & 3) * 2)) & 0x03
        return self._solar_base_days[term_index] + delta

    def _solar_term_for_date(self, year: int, month: int, day: int) -> int | None:
        t0 = (month - 1) * 2
        if self._solar_term_dom(year, t0) == day:
            return t0
        t1 = t0 + 1
        if self._solar_term_dom(year, t1) == day:
            return t1
        return None

    def from_gregorian(self, year: int, month: int, day: int) -> CalendarDate:
        g = date(year, month, day)  # validates Gregorian date
        if g < self._min_date or g > self._max_date:
            raise ValueError(
                f"Date {g.isoformat()} out of range [{self._min_date}..{self._max_date}]"
            )

        leap_month, month_mask, sf_date = self._read_lunar_entry(year)
        if g >= sf_date:
            lunar = self._resolve_lunar_in_year(
                year, leap_month, month_mask, (g - sf_date).days
            )
        elif year == self.start_year:
            days_since_jan1 = (g - self._min_date).days
            remaining_first = self._pre_month_len - self._pre_day + 1
            if days_since_jan1 < remaining_first:
                lunar = LunarDate(
                    year - 1,
                    self._pre_month,
                    self._pre_day + days_since_jan1,
                    self._pre_is_leap,
                )
            else:
                lunar = LunarDate(
                    year - 1,
                    12,
                    days_since_jan1 - remaining_first + 1,
                    False,
                )
        else:
            p_leap, p_mask, p_sf = self._read_lunar_entry(year - 1)
            lunar = self._resolve_lunar_in_year(
                year - 1, p_leap, p_mask, (g - p_sf).days
            )

        stem, branch = get_cycle_indices(lunar.year)
        weekday = (g.weekday() + 1) % 7  # Python Mon=0..Sun=6 -> Sun=0..Sat=6
        return CalendarDate(
            gregorian=g,
            weekday=weekday,
            lunar=lunar,
            stem_index=stem,
            branch_index=branch,
            solar_term=self._solar_term_for_date(year, month, day),
        )

    def from_lunar(
        self, year: int, month: int, day: int, is_leap_month: bool = False
    ) -> CalendarDate:
        if not (1 <= month <= 12) or not (1 <= day <= 30):
            raise ValueError(
                f"Invalid lunar date: {year}-{month}-{day} (leap={is_leap_month})"
            )

        if year == self.start_year - 1:
            remaining_first = self._pre_month_len - self._pre_day + 1
            if month == self._pre_month and is_leap_month == self._pre_is_leap:
                if day < self._pre_day or day > self._pre_month_len:
                    raise ValueError("Lunar date outside dataset range")
                g = self._min_date + timedelta(days=day - self._pre_day)
            elif (
                month == 12
                and not is_leap_month
                and (self._pre_month != 12 or self._pre_is_leap)
            ):
                if day > self._pre_next_month_len:
                    raise ValueError(f"Lunar month {year}-12 has {self._pre_next_month_len} days")
                g = self._min_date + timedelta(days=remaining_first + day - 1)
            else:
                raise ValueError("Lunar date outside dataset range")
        elif self.start_year <= year <= self.end_year:
            leap_month, month_mask, sf_date = self._read_lunar_entry(year)
            if is_leap_month and leap_month != month:
                raise ValueError(f"Lunar year {year} has no leap month {month}")

            offset = 0
            k = 0
            found = False
            for m in range(1, 13):
                reg_days = 30 if ((month_mask >> k) & 1) else 29
                k += 1
                if m == month and not is_leap_month:
                    if day > reg_days:
                        raise ValueError(f"Lunar month {year}-{month} has {reg_days} days")
                    offset += day - 1
                    found = True
                    break
                offset += reg_days
                if leap_month == m:
                    leap_days = 30 if ((month_mask >> k) & 1) else 29
                    k += 1
                    if m == month and is_leap_month:
                        if day > leap_days:
                            raise ValueError(
                                f"Lunar leap month {year}-{month} has {leap_days} days"
                            )
                        offset += day - 1
                        found = True
                        break
                    offset += leap_days
            if not found:
                raise ValueError("Invalid lunar date")
            g = sf_date + timedelta(days=offset)
        else:
            raise ValueError(f"Lunar year {year} out of range")

        if g < self._min_date or g > self._max_date:
            raise ValueError("Resolved Gregorian date outside dataset range")
        return self.from_gregorian(g.year, g.month, g.day)

    def get_solar_term_date(self, year: int, term_index: int) -> date:
        if not (0 <= term_index <= 23):
            raise ValueError(f"Solar term index must be 0..23, got {term_index}")
        return date(year, (term_index >> 1) + 1, self._solar_term_dom(year, term_index))

    def get_solar_terms(self, year: int) -> list[SolarTermDate]:
        return [
            SolarTermDate(t, self.get_solar_term_date(year, t))
            for t in range(24)
        ]

    def get_lunar_year_info(self, lunar_year: int) -> LunarYearInfo:
        leap_month, month_mask, sf_date = self._read_lunar_entry(lunar_year)
        month_count = 12 if leap_month == 0 else 13
        month_days = tuple(
            30 if ((month_mask >> k) & 1) else 29 for k in range(month_count)
        )
        stem, branch = get_cycle_indices(lunar_year)
        return LunarYearInfo(
            lunar_year=lunar_year,
            spring_festival=sf_date,
            leap_month=leap_month or None,
            month_days=month_days,
            total_days=sum(month_days),
            stem_index=stem,
            branch_index=branch,
        )
