#![no_std]

pub mod constants;
pub mod data;

pub use constants::{
    cycle_indices, lunar_month_name, solar_term_name, zodiac_name, Locale,
    EARTHLY_BRANCHES, HEAVENLY_STEMS, LUNAR_DAY_NAMES, WEEKDAY_NAMES,
};
pub use data::DEFAULT_CALENDAR_DATA;

const FLAG_HAS_METADATA: u8 = 0x01;
const HEADER_SIZE: usize = 36;
const FOOTER_SIZE: usize = 4;
const LUNAR_ENTRY_SIZE: usize = 3;
const SOLAR_TERM_ENTRY_SIZE: usize = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    TooShort,
    BadMagic,
    UnsupportedVersion(u8),
    UnsupportedFlags(u8),
    InvalidSize,
    CrcMismatch { stored: u32, computed: u32 },
    OutOfRange,
    InvalidDate,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct GregorianDate {
    pub year: i16,
    pub month: u8,
    pub day: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LunarDate {
    pub year: i16,
    pub month: u8,
    pub day: u8,
    pub is_leap_month: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CalendarDate {
    pub gregorian: GregorianDate,
    pub weekday: u8, // 0 = Sunday .. 6 = Saturday
    pub lunar: LunarDate,
    pub stem_index: u8,
    pub branch_index: u8,
    pub solar_term: Option<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LunarYearInfo {
    pub lunar_year: i16,
    pub spring_festival: GregorianDate,
    pub leap_month: Option<u8>,
    pub month_count: u8,
    pub month_days: [u8; 13],
    pub total_days: u16,
    pub stem_index: u8,
    pub branch_index: u8,
}

/// Bitwise IEEE 802.3 CRC-32 with zero RAM/Flash lookup table.
pub fn crc32(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xffff_ffff;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..8 {
            let mask = (crc & 1).wrapping_neg();
            crc = (crc >> 1) ^ (0xedb8_8320 & mask);
        }
    }
    !crc
}

fn is_gregorian_leap(y: i32) -> bool {
    (y % 4 == 0) && (y % 100 != 0 || y % 400 == 0)
}

fn days_in_gregorian_month(y: i32, m: u8) -> u8 {
    const DAYS: [u8; 12] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if !(1..=12).contains(&m) {
        return 0;
    }
    if m == 2 && is_gregorian_leap(y) {
        return 29;
    }
    DAYS[(m - 1) as usize]
}

fn days_from_civil(y: i32, m: u8, d: u8) -> i32 {
    let yr = y - if m <= 2 { 1 } else { 0 };
    let era = if yr >= 0 { yr } else { yr - 399 } / 400;
    let yoe = (yr - era * 400) as u32;
    let mp = if m > 2 {
        u32::from(m) - 3
    } else {
        u32::from(m) + 9
    };
    let doy = (153 * mp + 2) / 5 + u32::from(d) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + (doe as i32) - 719_468
}

fn civil_from_days(z: i32) -> GregorianDate {
    let zz = z + 719_468;
    let era = if zz >= 0 { zz } else { zz - 146_096 } / 146_097;
    let doe = (zz - era * 146_097) as u32;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let mut y = (yoe as i32) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    if m <= 2 {
        y += 1;
    }
    GregorianDate {
        year: y as i16,
        month: m as u8,
        day: d as u8,
    }
}

fn weekday_from_days(z: i32) -> u8 {
    (z + 4).rem_euclid(7) as u8
}

#[derive(Clone, Copy)]
struct RawLunarEntry {
    lunar_year: i16,
    leap_month: u8,
    month_mask: u16,
    sf_epoch_day: i32,
}

/// Zero-dependency, `no_std`, zero-allocation TCCD v1 reader.
#[derive(Debug, Clone, Copy)]
pub struct Database<'a> {
    data: &'a [u8],
    start_year: u16,
    end_year: u16,
    year_count: u16,
    crc32: u32,
    metadata: &'a [u8],
    pre_month: u8,
    pre_is_leap: bool,
    pre_day: u8,
    pre_month_len: u8,
    pre_next_month_len: u8,
    solar_base_days: [u8; 24],
    min_epoch_day: i32,
    max_epoch_day: i32,
}

impl Database<'static> {
    /// Open the built-in TCCD v1 calendar database embedded in this crate (1901-2100).
    pub fn builtin() -> Result<Self, Error> {
        Self::from_bytes(DEFAULT_CALENDAR_DATA)
    }
}

impl<'a> Database<'a> {
    pub fn from_bytes(data: &'a [u8]) -> Result<Self, Error> {
        if data.len() < HEADER_SIZE + FOOTER_SIZE {
            return Err(Error::TooShort);
        }
        if &data[0..4] != b"TCCD" {
            return Err(Error::BadMagic);
        }
        if data[4] != 1 {
            return Err(Error::UnsupportedVersion(data[4]));
        }
        let flags = data[5];
        if (flags & !FLAG_HAS_METADATA) != 0 {
            return Err(Error::UnsupportedFlags(flags));
        }

        let start_year = u16::from_le_bytes([data[6], data[7]]);
        let year_count = u16::from_le_bytes([data[8], data[9]]);
        if year_count == 0 {
            return Err(Error::InvalidSize);
        }

        let meta_offset = HEADER_SIZE
            + usize::from(year_count) * (LUNAR_ENTRY_SIZE + SOLAR_TERM_ENTRY_SIZE);
        let (expected_size, metadata): (usize, &'a [u8]) = if (flags & FLAG_HAS_METADATA) != 0 {
            if data.len() < meta_offset + 2 + FOOTER_SIZE {
                return Err(Error::InvalidSize);
            }
            let meta_len =
                usize::from(u16::from_le_bytes([data[meta_offset], data[meta_offset + 1]]));
            let exp = meta_offset + 2 + meta_len + FOOTER_SIZE;
            if data.len() != exp {
                return Err(Error::InvalidSize);
            }
            (exp, &data[meta_offset + 2..meta_offset + 2 + meta_len])
        } else {
            (meta_offset + FOOTER_SIZE, &[])
        };
        if data.len() != expected_size {
            return Err(Error::InvalidSize);
        }

        let payload_len = data.len() - FOOTER_SIZE;
        let stored = u32::from_le_bytes([
            data[payload_len],
            data[payload_len + 1],
            data[payload_len + 2],
            data[payload_len + 3],
        ]);
        let computed = crc32(&data[..payload_len]);
        if stored != computed {
            return Err(Error::CrcMismatch { stored, computed });
        }

        let pre_raw = u16::from_le_bytes([data[10], data[11]]);
        let mut solar_base_days = [0u8; 24];
        solar_base_days.copy_from_slice(&data[12..36]);

        let end_year = start_year + year_count - 1;
        Ok(Self {
            data,
            start_year,
            end_year,
            year_count,
            crc32: stored,
            metadata,
            pre_month: (pre_raw & 0x0f) as u8,
            pre_is_leap: ((pre_raw >> 4) & 1) == 1,
            pre_day: ((pre_raw >> 5) & 0x1f) as u8,
            pre_month_len: if ((pre_raw >> 10) & 1) == 1 { 30 } else { 29 },
            pre_next_month_len: if ((pre_raw >> 11) & 1) == 1 { 30 } else { 29 },
            solar_base_days,
            min_epoch_day: days_from_civil(i32::from(start_year), 1, 1),
            max_epoch_day: days_from_civil(i32::from(end_year), 12, 31),
        })
    }

    pub fn start_year(&self) -> u16 {
        self.start_year
    }

    pub fn end_year(&self) -> u16 {
        self.end_year
    }

    pub fn crc32(&self) -> u32 {
        self.crc32
    }

    pub fn metadata_bytes(&self) -> &'a [u8] {
        self.metadata
    }

    pub fn metadata(&self) -> &'a str {
        core::str::from_utf8(self.metadata).unwrap_or("")
    }

    fn read_lunar_entry(&self, year: i16) -> Result<RawLunarEntry, Error> {
        if year < self.start_year as i16 || year > self.end_year as i16 {
            return Err(Error::OutOfRange);
        }
        let idx = (year as u16 - self.start_year) as usize;
        let off = HEADER_SIZE + idx * LUNAR_ENTRY_SIZE;
        let raw24 = u32::from(self.data[off])
            | (u32::from(self.data[off + 1]) << 8)
            | (u32::from(self.data[off + 2]) << 16);

        let leap_month = (raw24 & 0x0f) as u8;
        let month_mask = ((raw24 >> 4) & 0x1fff) as u16;
        let sf_offset = ((raw24 >> 17) & 0x1f) as i32;
        let sf_epoch_day = days_from_civil(i32::from(year), 1, 21) + sf_offset;

        Ok(RawLunarEntry {
            lunar_year: year,
            leap_month,
            month_mask,
            sf_epoch_day,
        })
    }

    fn resolve_lunar_in_year(entry: RawLunarEntry, day_offset: i32) -> Result<LunarDate, Error> {
        let mut remaining = day_offset;
        let mut k = 0u8;

        for m in 1u8..=12u8 {
            let reg_days = if ((entry.month_mask >> k) & 1) == 1 { 30 } else { 29 };
            k += 1;
            if remaining < reg_days {
                return Ok(LunarDate {
                    year: entry.lunar_year,
                    month: m,
                    day: (remaining + 1) as u8,
                    is_leap_month: false,
                });
            }
            remaining -= reg_days;

            if entry.leap_month == m {
                let leap_days = if ((entry.month_mask >> k) & 1) == 1 { 30 } else { 29 };
                k += 1;
                if remaining < leap_days {
                    return Ok(LunarDate {
                        year: entry.lunar_year,
                        month: m,
                        day: (remaining + 1) as u8,
                        is_leap_month: true,
                    });
                }
                remaining -= leap_days;
            }
        }
        Err(Error::OutOfRange)
    }

    fn solar_term_dom(&self, year: i16, term_index: u8) -> u8 {
        let idx = (year as u16 - self.start_year) as usize;
        let base = HEADER_SIZE
            + usize::from(self.year_count) * LUNAR_ENTRY_SIZE
            + idx * SOLAR_TERM_ENTRY_SIZE;
        let byte_val = self.data[base + usize::from(term_index >> 2)];
        let delta = (byte_val >> ((term_index & 3) * 2)) & 0x03;
        self.solar_base_days[usize::from(term_index)] + delta
    }

    fn solar_term_for_date(&self, year: i16, month: u8, day: u8) -> Option<u8> {
        let t0 = (month - 1) * 2;
        if self.solar_term_dom(year, t0) == day {
            return Some(t0);
        }
        let t1 = t0 + 1;
        if self.solar_term_dom(year, t1) == day {
            return Some(t1);
        }
        None
    }

    pub fn from_gregorian(&self, year: i16, month: u8, day: u8) -> Result<CalendarDate, Error> {
        if year < self.start_year as i16 || year > self.end_year as i16 {
            return Err(Error::OutOfRange);
        }
        let max_dom = days_in_gregorian_month(i32::from(year), month);
        if max_dom == 0 || day < 1 || day > max_dom {
            return Err(Error::InvalidDate);
        }

        let epoch_day = days_from_civil(i32::from(year), month, day);
        let curr = self.read_lunar_entry(year)?;

        let lunar = if epoch_day >= curr.sf_epoch_day {
            Self::resolve_lunar_in_year(curr, epoch_day - curr.sf_epoch_day)?
        } else if year as u16 == self.start_year {
            let days_since_jan1 = epoch_day - self.min_epoch_day;
            let remaining_first = i32::from(self.pre_month_len) - i32::from(self.pre_day) + 1;
            if days_since_jan1 < remaining_first {
                LunarDate {
                    year: year - 1,
                    month: self.pre_month,
                    day: (i32::from(self.pre_day) + days_since_jan1) as u8,
                    is_leap_month: self.pre_is_leap,
                }
            } else {
                LunarDate {
                    year: year - 1,
                    month: 12,
                    day: (days_since_jan1 - remaining_first + 1) as u8,
                    is_leap_month: false,
                }
            }
        } else {
            let prev = self.read_lunar_entry(year - 1)?;
            Self::resolve_lunar_in_year(prev, epoch_day - prev.sf_epoch_day)?
        };

        let (stem_index, branch_index) = cycle_indices(lunar.year);
        Ok(CalendarDate {
            gregorian: GregorianDate { year, month, day },
            weekday: weekday_from_days(epoch_day),
            lunar,
            stem_index,
            branch_index,
            solar_term: self.solar_term_for_date(year, month, day),
        })
    }

    pub fn from_lunar(
        &self,
        year: i16,
        month: u8,
        day: u8,
        is_leap_month: bool,
    ) -> Result<CalendarDate, Error> {
        if !(1..=12).contains(&month) || !(1..=30).contains(&day) {
            return Err(Error::InvalidDate);
        }

        let epoch_day = if year == (self.start_year as i16) - 1 {
            let remaining_first = i32::from(self.pre_month_len) - i32::from(self.pre_day) + 1;
            if month == self.pre_month && is_leap_month == self.pre_is_leap {
                if day < self.pre_day || day > self.pre_month_len {
                    return Err(Error::OutOfRange);
                }
                self.min_epoch_day + (i32::from(day) - i32::from(self.pre_day))
            } else if month == 12 && !is_leap_month && (self.pre_month != 12 || self.pre_is_leap) {
                if day > self.pre_next_month_len {
                    return Err(Error::InvalidDate);
                }
                self.min_epoch_day + remaining_first + i32::from(day) - 1
            } else {
                return Err(Error::OutOfRange);
            }
        } else if year >= self.start_year as i16 && year <= self.end_year as i16 {
            let entry = self.read_lunar_entry(year)?;
            if is_leap_month && entry.leap_month != month {
                return Err(Error::InvalidDate);
            }
            let mut offset = 0i32;
            let mut k = 0u8;
            let mut found = false;

            for m in 1u8..=12u8 {
                let reg_days = if ((entry.month_mask >> k) & 1) == 1 { 30u8 } else { 29u8 };
                k += 1;
                if m == month && !is_leap_month {
                    if day > reg_days {
                        return Err(Error::InvalidDate);
                    }
                    offset += i32::from(day) - 1;
                    found = true;
                    break;
                }
                offset += i32::from(reg_days);

                if entry.leap_month == m {
                    let leap_days = if ((entry.month_mask >> k) & 1) == 1 { 30u8 } else { 29u8 };
                    k += 1;
                    if m == month && is_leap_month {
                        if day > leap_days {
                            return Err(Error::InvalidDate);
                        }
                        offset += i32::from(day) - 1;
                        found = true;
                        break;
                    }
                    offset += i32::from(leap_days);
                }
            }
            if !found {
                return Err(Error::InvalidDate);
            }
            entry.sf_epoch_day + offset
        } else {
            return Err(Error::OutOfRange);
        };

        if epoch_day < self.min_epoch_day || epoch_day > self.max_epoch_day {
            return Err(Error::OutOfRange);
        }

        let g = civil_from_days(epoch_day);
        self.from_gregorian(g.year, g.month, g.day)
    }

    pub fn solar_term_date(&self, year: i16, term_index: u8) -> Result<GregorianDate, Error> {
        if year < self.start_year as i16 || year > self.end_year as i16 {
            return Err(Error::OutOfRange);
        }
        if term_index >= 24 {
            return Err(Error::InvalidDate);
        }
        Ok(GregorianDate {
            year,
            month: (term_index >> 1) + 1,
            day: self.solar_term_dom(year, term_index),
        })
    }

    pub fn lunar_year_info(&self, lunar_year: i16) -> Result<LunarYearInfo, Error> {
        let entry = self.read_lunar_entry(lunar_year)?;
        let month_count = if entry.leap_month == 0 { 12u8 } else { 13u8 };
        let mut month_days = [0u8; 13];
        let mut total_days = 0u16;

        for k in 0..usize::from(month_count) {
            let len = if ((entry.month_mask >> k) & 1) == 1 { 30u8 } else { 29u8 };
            month_days[k] = len;
            total_days += u16::from(len);
        }
        let (stem_index, branch_index) = cycle_indices(lunar_year);
        Ok(LunarYearInfo {
            lunar_year,
            spring_festival: civil_from_days(entry.sf_epoch_day),
            leap_month: if entry.leap_month == 0 {
                None
            } else {
                Some(entry.leap_month)
            },
            month_count,
            month_days,
            total_days,
            stem_index,
            branch_index,
        })
    }
}
