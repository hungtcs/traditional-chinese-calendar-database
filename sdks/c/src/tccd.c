#include "tccd.h"

#ifndef TCCD_NO_EMBEDDED_DATA
#include "tccd_data.h"
#endif

#if defined(__AVR__) && defined(TCCD_USE_PROGMEM)
#include <avr/pgmspace.h>
#define TCCD_READ_U8(ptr, idx) ((uint8_t)pgm_read_byte((ptr) + (idx)))
#else
#define TCCD_READ_U8(ptr, idx) ((ptr)[(idx)])
#endif

static uint16_t read_u16_le(const uint8_t *p, size_t off) {
  return (uint16_t)((uint16_t)TCCD_READ_U8(p, off) |
                    ((uint16_t)TCCD_READ_U8(p, off + 1u) << 8));
}

static uint32_t read_u24_le(const uint8_t *p, size_t off) {
  return (uint32_t)TCCD_READ_U8(p, off) |
         ((uint32_t)TCCD_READ_U8(p, off + 1u) << 8) |
         ((uint32_t)TCCD_READ_U8(p, off + 2u) << 16);
}

static uint32_t read_u32_le(const uint8_t *p, size_t off) {
  return (uint32_t)TCCD_READ_U8(p, off) |
         ((uint32_t)TCCD_READ_U8(p, off + 1u) << 8) |
         ((uint32_t)TCCD_READ_U8(p, off + 2u) << 16) |
         ((uint32_t)TCCD_READ_U8(p, off + 3u) << 24);
}

static bool is_gregorian_leap(int32_t y) {
  return (y % 4 == 0) && (y % 100 != 0 || y % 400 == 0);
}

static uint8_t days_in_gregorian_month(int32_t y, uint8_t m) {
  static const uint8_t kDays[12] = {
      31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
  if (m < 1u || m > 12u) {
    return 0u;
  }
  if (m == 2u && is_gregorian_leap(y)) {
    return 29u;
  }
  return kDays[m - 1u];
}

/* Howard Hinnant's civil-to-days algorithm (epoch: 1970-01-01 = 0). */
static int32_t days_from_civil(int32_t y, uint8_t m, uint8_t d) {
  int32_t yr = y - (m <= 2u ? 1 : 0);
  int32_t era = (yr >= 0 ? yr : yr - 399) / 400;
  uint32_t yoe = (uint32_t)(yr - era * 400);
  uint32_t mp = (uint32_t)m + (m > 2u ? (uint32_t)-3 : 9u);
  uint32_t doy = (153u * mp + 2u) / 5u + (uint32_t)d - 1u;
  uint32_t doe = yoe * 365u + yoe / 4u - yoe / 100u + doy;
  return era * 146097 + (int32_t)doe - 719468;
}

/* Howard Hinnant's days-to-civil algorithm (inverse of days_from_civil). */
static void civil_from_days(int32_t z, tccd_gregorian *out) {
  int32_t zz = z + 719468;
  int32_t era = (zz >= 0 ? zz : zz - 146096) / 146097;
  uint32_t doe = (uint32_t)(zz - era * 146097);
  uint32_t yoe =
      (doe - doe / 1460u + doe / 36524u - doe / 146096u) / 365u;
  int32_t y = (int32_t)yoe + era * 400;
  uint32_t doy = doe - (365u * yoe + yoe / 4u - yoe / 100u);
  uint32_t mp = (5u * doy + 2u) / 153u;
  uint32_t d = doy - (153u * mp + 2u) / 5u + 1u;
  uint32_t m = mp + (mp < 10u ? 3u : (uint32_t)-9);
  y += (m <= 2u ? 1 : 0);
  out->year = (int16_t)y;
  out->month = (uint8_t)m;
  out->day = (uint8_t)d;
}

/* 1970-01-01 was Thursday (4). Returns 0 = Sunday .. 6 = Saturday. */
static uint8_t weekday_from_days(int32_t z) {
  int32_t w = (z + 4) % 7;
  return (uint8_t)(w < 0 ? w + 7 : w);
}

static void compute_cycle(int16_t lunar_year, uint8_t *stem, uint8_t *branch) {
  int32_t s = ((int32_t)lunar_year - 4) % 10;
  int32_t b = ((int32_t)lunar_year - 4) % 12;
  *stem = (uint8_t)(s < 0 ? s + 10 : s);
  *branch = (uint8_t)(b < 0 ? b + 12 : b);
}

typedef struct raw_lunar_entry {
  int16_t lunar_year;
  uint8_t leap_month;
  uint16_t month_mask;
  uint8_t sf_offset;
  int32_t sf_epoch_day;
} raw_lunar_entry;

static raw_lunar_entry read_lunar_entry(const tccd_db *db, int16_t year) {
  size_t idx = (size_t)((uint16_t)year - db->start_year);
  size_t off = (size_t)TCCD_HEADER_SIZE + idx * (size_t)TCCD_LUNAR_ENTRY_SIZE;
  uint32_t raw24 = read_u24_le(db->data, off);

  raw_lunar_entry e;
  e.lunar_year = year;
  e.leap_month = (uint8_t)(raw24 & 0x0fu);
  e.month_mask = (uint16_t)((raw24 >> 4) & 0x1fffu);
  e.sf_offset = (uint8_t)((raw24 >> 17) & 0x1fu);
  e.sf_epoch_day = days_from_civil((int32_t)year, 1u, 21u) + (int32_t)e.sf_offset;
  return e;
}

static bool resolve_lunar_in_year(
    const raw_lunar_entry *entry,
    int32_t day_offset,
    tccd_lunar *out) {
  int32_t remaining = day_offset;
  uint8_t k = 0u;

  for (uint8_t m = 1u; m <= 12u; m++) {
    int32_t reg_days = ((entry->month_mask >> k) & 1u) ? 30 : 29;
    k++;
    if (remaining < reg_days) {
      out->year = entry->lunar_year;
      out->month = m;
      out->day = (uint8_t)(remaining + 1);
      out->is_leap_month = false;
      return true;
    }
    remaining -= reg_days;

    if (entry->leap_month == m) {
      int32_t leap_days = ((entry->month_mask >> k) & 1u) ? 30 : 29;
      k++;
      if (remaining < leap_days) {
        out->year = entry->lunar_year;
        out->month = m;
        out->day = (uint8_t)(remaining + 1);
        out->is_leap_month = true;
        return true;
      }
      remaining -= leap_days;
    }
  }
  return false;
}

static uint8_t read_solar_term_dom(
    const tccd_db *db,
    int16_t year,
    uint8_t term_index) {
  size_t idx = (size_t)((uint16_t)year - db->start_year);
  size_t solar_base = (size_t)TCCD_HEADER_SIZE +
                      (size_t)db->year_count * (size_t)TCCD_LUNAR_ENTRY_SIZE +
                      idx * (size_t)TCCD_SOLAR_TERM_ENTRY_SIZE;
  uint8_t byte_val = TCCD_READ_U8(db->data, solar_base + (size_t)(term_index >> 2));
  uint8_t shift = (uint8_t)((term_index & 3u) * 2u);
  uint8_t delta = (uint8_t)((byte_val >> shift) & 0x03u);
  return (uint8_t)(db->solar_term_base_days[term_index] + delta);
}

static int8_t find_solar_term_for_date(
    const tccd_db *db,
    int16_t year,
    uint8_t month,
    uint8_t day) {
  uint8_t t0 = (uint8_t)((month - 1u) * 2u);
  if (read_solar_term_dom(db, year, t0) == day) {
    return (int8_t)t0;
  }
  uint8_t t1 = (uint8_t)(t0 + 1u);
  if (read_solar_term_dom(db, year, t1) == day) {
    return (int8_t)t1;
  }
  return TCCD_NO_SOLAR_TERM;
}

uint32_t tccd_crc32(const uint8_t *data, size_t size) {
  uint32_t crc = 0xffffffffu;
  for (size_t i = 0; i < size; i++) {
    crc ^= (uint32_t)TCCD_READ_U8(data, i);
    for (uint8_t b = 0; b < 8u; b++) {
      uint32_t mask = (uint32_t)(-(int32_t)(crc & 1u));
      crc = (crc >> 1) ^ (0xedb88320u & mask);
    }
  }
  return ~crc;
}

tccd_status tccd_init(tccd_db *db, const uint8_t *data, size_t size) {
  if (db == NULL || data == NULL) {
    return TCCD_ERR_NULL;
  }
  if (size < (size_t)(TCCD_HEADER_SIZE + TCCD_FOOTER_SIZE)) {
    return TCCD_ERR_TOO_SHORT;
  }
  if (TCCD_READ_U8(data, 0u) != 'T' || TCCD_READ_U8(data, 1u) != 'C' ||
      TCCD_READ_U8(data, 2u) != 'C' || TCCD_READ_U8(data, 3u) != 'D') {
    return TCCD_ERR_BAD_MAGIC;
  }
  if (TCCD_READ_U8(data, 4u) != TCCD_FORMAT_VERSION) {
    return TCCD_ERR_BAD_VERSION;
  }
  uint8_t flags = TCCD_READ_U8(data, 5u);
  if ((flags & (uint8_t)(~TCCD_FLAG_HAS_METADATA)) != 0u) {
    return TCCD_ERR_BAD_FLAGS;
  }

  uint16_t start_year = read_u16_le(data, 6u);
  uint16_t year_count = read_u16_le(data, 8u);
  if (year_count == 0u) {
    return TCCD_ERR_BAD_SIZE;
  }

  size_t meta_offset =
      (size_t)TCCD_HEADER_SIZE +
      (size_t)year_count *
          (size_t)(TCCD_LUNAR_ENTRY_SIZE + TCCD_SOLAR_TERM_ENTRY_SIZE);
  uint16_t meta_len = 0u;
  size_t expected_size = meta_offset + (size_t)TCCD_FOOTER_SIZE;

  if ((flags & TCCD_FLAG_HAS_METADATA) != 0u) {
    if (size < meta_offset + 2u + (size_t)TCCD_FOOTER_SIZE) {
      return TCCD_ERR_BAD_SIZE;
    }
    meta_len = read_u16_le(data, meta_offset);
    expected_size = meta_offset + 2u + (size_t)meta_len + (size_t)TCCD_FOOTER_SIZE;
  }
  if (size != expected_size) {
    return TCCD_ERR_BAD_SIZE;
  }

  uint32_t stored_crc = read_u32_le(data, size - (size_t)TCCD_FOOTER_SIZE);
  uint32_t computed_crc = tccd_crc32(data, size - (size_t)TCCD_FOOTER_SIZE);
  if (stored_crc != computed_crc) {
    return TCCD_ERR_BAD_CRC;
  }

  uint16_t pre_raw = read_u16_le(data, 10u);

  db->data = data;
  db->size = size;
  db->start_year = start_year;
  db->year_count = year_count;
  db->end_year = (uint16_t)(start_year + year_count - 1u);
  db->crc32 = stored_crc;
  db->metadata_offset = (flags & TCCD_FLAG_HAS_METADATA) ? (meta_offset + 2u) : 0u;
  db->metadata_size = meta_len;
  db->pre_month = (uint8_t)(pre_raw & 0x0fu);
  db->pre_is_leap = ((pre_raw >> 4) & 1u) != 0u;
  db->pre_day = (uint8_t)((pre_raw >> 5) & 0x1fu);
  db->pre_month_len = ((pre_raw >> 10) & 1u) ? 30u : 29u;
  db->pre_next_month_len = ((pre_raw >> 11) & 1u) ? 30u : 29u;

  for (size_t t = 0; t < 24u; t++) {
    db->solar_term_base_days[t] = TCCD_READ_U8(data, 12u + t);
  }

  db->min_epoch_day = days_from_civil((int32_t)db->start_year, 1u, 1u);
  db->max_epoch_day = days_from_civil((int32_t)db->end_year, 12u, 31u);

  return TCCD_OK;
}

#ifndef TCCD_NO_EMBEDDED_DATA
tccd_status tccd_init_default(tccd_db *db) {
  return tccd_init(db, TCCD_CALENDAR_DATA, TCCD_CALENDAR_DATA_SIZE);
}
#endif

const uint8_t *tccd_metadata(const tccd_db *db, uint16_t *out_len) {
  if (out_len != NULL) {
    *out_len = 0u;
  }
  if (db == NULL || db->data == NULL || db->metadata_size == 0u) {
    return NULL;
  }
  if (out_len != NULL) {
    *out_len = db->metadata_size;
  }
  return db->data + db->metadata_offset;
}

tccd_status tccd_from_gregorian(
    const tccd_db *db,
    int16_t year,
    uint8_t month,
    uint8_t day,
    tccd_date *out) {
  if (db == NULL || out == NULL) {
    return TCCD_ERR_NULL;
  }
  if (year < (int16_t)db->start_year || year > (int16_t)db->end_year) {
    return TCCD_ERR_OUT_OF_RANGE;
  }
  uint8_t max_dom = days_in_gregorian_month((int32_t)year, month);
  if (max_dom == 0u || day < 1u || day > max_dom) {
    return TCCD_ERR_INVALID_DATE;
  }

  int32_t epoch_day = days_from_civil((int32_t)year, month, day);
  raw_lunar_entry curr = read_lunar_entry(db, year);
  tccd_lunar lunar;

  if (epoch_day >= curr.sf_epoch_day) {
    if (!resolve_lunar_in_year(&curr, epoch_day - curr.sf_epoch_day, &lunar)) {
      return TCCD_ERR_OUT_OF_RANGE;
    }
  } else if ((uint16_t)year == db->start_year) {
    int32_t days_since_jan1 = epoch_day - db->min_epoch_day;
    int32_t remaining_first = (int32_t)db->pre_month_len - (int32_t)db->pre_day + 1;
    lunar.year = (int16_t)(year - 1);
    if (days_since_jan1 < remaining_first) {
      lunar.month = db->pre_month;
      lunar.day = (uint8_t)((int32_t)db->pre_day + days_since_jan1);
      lunar.is_leap_month = db->pre_is_leap;
    } else {
      lunar.month = 12u;
      lunar.day = (uint8_t)(days_since_jan1 - remaining_first + 1);
      lunar.is_leap_month = false;
    }
  } else {
    raw_lunar_entry prev = read_lunar_entry(db, (int16_t)(year - 1));
    if (!resolve_lunar_in_year(&prev, epoch_day - prev.sf_epoch_day, &lunar)) {
      return TCCD_ERR_OUT_OF_RANGE;
    }
  }

  out->gregorian.year = year;
  out->gregorian.month = month;
  out->gregorian.day = day;
  out->lunar = lunar;
  out->weekday = weekday_from_days(epoch_day);
  compute_cycle(lunar.year, &out->stem_index, &out->branch_index);
  out->solar_term = find_solar_term_for_date(db, year, month, day);
  return TCCD_OK;
}

tccd_status tccd_from_lunar(
    const tccd_db *db,
    int16_t year,
    uint8_t month,
    uint8_t day,
    bool is_leap_month,
    tccd_date *out) {
  if (db == NULL || out == NULL) {
    return TCCD_ERR_NULL;
  }
  if (month < 1u || month > 12u || day < 1u || day > 30u) {
    return TCCD_ERR_INVALID_DATE;
  }

  int32_t epoch_day = 0;

  if (year == (int16_t)(db->start_year - 1u)) {
    int32_t remaining_first = (int32_t)db->pre_month_len - (int32_t)db->pre_day + 1;
    if (month == db->pre_month && is_leap_month == db->pre_is_leap) {
      if (day < db->pre_day || day > db->pre_month_len) {
        return TCCD_ERR_OUT_OF_RANGE;
      }
      epoch_day = db->min_epoch_day + ((int32_t)day - (int32_t)db->pre_day);
    } else if (month == 12u && !is_leap_month &&
               (db->pre_month != 12u || db->pre_is_leap)) {
      if (day > db->pre_next_month_len) {
        return TCCD_ERR_INVALID_DATE;
      }
      epoch_day = db->min_epoch_day + remaining_first + (int32_t)day - 1;
    } else {
      return TCCD_ERR_OUT_OF_RANGE;
    }
  } else if (year >= (int16_t)db->start_year && year <= (int16_t)db->end_year) {
    raw_lunar_entry entry = read_lunar_entry(db, year);
    if (is_leap_month && entry.leap_month != month) {
      return TCCD_ERR_INVALID_DATE;
    }

    int32_t offset = 0;
    uint8_t k = 0u;
    bool found = false;

    for (uint8_t m = 1u; m <= 12u; m++) {
      uint8_t reg_days = ((entry.month_mask >> k) & 1u) ? 30u : 29u;
      k++;
      if (m == month && !is_leap_month) {
        if (day > reg_days) {
          return TCCD_ERR_INVALID_DATE;
        }
        offset += (int32_t)day - 1;
        found = true;
        break;
      }
      offset += (int32_t)reg_days;

      if (entry.leap_month == m) {
        uint8_t leap_days = ((entry.month_mask >> k) & 1u) ? 30u : 29u;
        k++;
        if (m == month && is_leap_month) {
          if (day > leap_days) {
            return TCCD_ERR_INVALID_DATE;
          }
          offset += (int32_t)day - 1;
          found = true;
          break;
        }
        offset += (int32_t)leap_days;
      }
    }

    if (!found) {
      return TCCD_ERR_INVALID_DATE;
    }
    epoch_day = entry.sf_epoch_day + offset;
  } else {
    return TCCD_ERR_OUT_OF_RANGE;
  }

  if (epoch_day < db->min_epoch_day || epoch_day > db->max_epoch_day) {
    return TCCD_ERR_OUT_OF_RANGE;
  }

  tccd_gregorian g;
  civil_from_days(epoch_day, &g);
  return tccd_from_gregorian(db, g.year, g.month, g.day, out);
}

tccd_status tccd_get_solar_term_date(
    const tccd_db *db,
    int16_t year,
    uint8_t term_index,
    tccd_gregorian *out) {
  if (db == NULL || out == NULL) {
    return TCCD_ERR_NULL;
  }
  if (year < (int16_t)db->start_year || year > (int16_t)db->end_year) {
    return TCCD_ERR_OUT_OF_RANGE;
  }
  if (term_index >= 24u) {
    return TCCD_ERR_INVALID_DATE;
  }

  out->year = year;
  out->month = (uint8_t)((term_index >> 1) + 1u);
  out->day = read_solar_term_dom(db, year, term_index);
  return TCCD_OK;
}

tccd_status tccd_get_lunar_year_info(
    const tccd_db *db,
    int16_t lunar_year,
    tccd_lunar_year_info *out) {
  if (db == NULL || out == NULL) {
    return TCCD_ERR_NULL;
  }
  if (lunar_year < (int16_t)db->start_year ||
      lunar_year > (int16_t)db->end_year) {
    return TCCD_ERR_OUT_OF_RANGE;
  }

  raw_lunar_entry e = read_lunar_entry(db, lunar_year);
  out->lunar_year = lunar_year;
  civil_from_days(e.sf_epoch_day, &out->spring_festival);
  out->leap_month = e.leap_month;
  out->month_count = (e.leap_month == 0u) ? 12u : 13u;

  uint16_t total = 0u;
  for (uint8_t k = 0u; k < 13u; k++) {
    if (k < out->month_count) {
      uint8_t len = ((e.month_mask >> k) & 1u) ? 30u : 29u;
      out->month_days[k] = len;
      total = (uint16_t)(total + len);
    } else {
      out->month_days[k] = 0u;
    }
  }
  out->total_days = total;
  compute_cycle(lunar_year, &out->stem_index, &out->branch_index);
  return TCCD_OK;
}
