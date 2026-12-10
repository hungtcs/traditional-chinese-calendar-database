/* TCCD v1 C99 Calendar SDK
 * Zero dynamic allocation, zero floating-point, zero OS dependencies.
 * Compatible with desktop C/C++, Arduino, PlatformIO, ESP-IDF, and bare-metal MCUs.
 */
#ifndef TCCD_H
#define TCCD_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define TCCD_FORMAT_VERSION 1u
#define TCCD_FLAG_HAS_METADATA 0x01u
#define TCCD_HEADER_SIZE 36u
#define TCCD_FOOTER_SIZE 4u
#define TCCD_LUNAR_ENTRY_SIZE 3u
#define TCCD_SOLAR_TERM_ENTRY_SIZE 6u
#define TCCD_NO_SOLAR_TERM (-1)

typedef enum tccd_status {
  TCCD_OK = 0,
  TCCD_ERR_NULL = 1,
  TCCD_ERR_TOO_SHORT = 2,
  TCCD_ERR_BAD_MAGIC = 3,
  TCCD_ERR_BAD_VERSION = 4,
  TCCD_ERR_BAD_FLAGS = 5,
  TCCD_ERR_BAD_SIZE = 6,
  TCCD_ERR_BAD_CRC = 7,
  TCCD_ERR_OUT_OF_RANGE = 8,
  TCCD_ERR_INVALID_DATE = 9
} tccd_status;

typedef struct tccd_gregorian {
  int16_t year;
  uint8_t month; /* 1..12 */
  uint8_t day;   /* 1..31 */
} tccd_gregorian;

typedef struct tccd_lunar {
  int16_t year;
  uint8_t month;      /* 1..12 */
  uint8_t day;        /* 1..30 */
  bool is_leap_month; /* true if intercalary (leap) month */
} tccd_lunar;

typedef struct tccd_date {
  tccd_gregorian gregorian;
  tccd_lunar lunar;
  uint8_t weekday;      /* 0 = Sunday .. 6 = Saturday */
  uint8_t stem_index;   /* 0 = 甲 .. 9 = 癸 */
  uint8_t branch_index; /* 0 = 子/鼠 .. 11 = 亥/豬 */
  int8_t solar_term;    /* 0..23 if solar term falls on this date, else -1 */
} tccd_date;

typedef struct tccd_lunar_year_info {
  int16_t lunar_year;
  tccd_gregorian spring_festival;
  uint8_t leap_month;      /* 0 = no leap month, 1..12 = leap month */
  uint8_t month_count;     /* 12 or 13 */
  uint8_t month_days[13];  /* 29 or 30 for indices 0..month_count-1 */
  uint16_t total_days;     /* 353..385 */
  uint8_t stem_index;      /* 0..9 */
  uint8_t branch_index;    /* 0..11 */
} tccd_lunar_year_info;

typedef struct tccd_db {
  const uint8_t *data;
  size_t size;
  uint16_t start_year;
  uint16_t end_year;
  uint16_t year_count;
  uint32_t crc32;
  size_t metadata_offset;
  uint16_t metadata_size;
  uint8_t pre_month;
  uint8_t pre_day;
  bool pre_is_leap;
  uint8_t pre_month_len;
  uint8_t pre_next_month_len;
  uint8_t solar_term_base_days[24];
  int32_t min_epoch_day;
  int32_t max_epoch_day;
} tccd_db;

/**
 * Compute IEEE 802.3 CRC-32 without any RAM/Flash lookup table.
 */
uint32_t tccd_crc32(const uint8_t *data, size_t size);

/**
 * Initialize and validate a TCCD v1 database handle from raw binary bytes.
 * The caller must keep `data` alive for the lifetime of `db`.
 * On AVR, define TCCD_USE_PROGMEM before compiling tccd.c to read directly from Flash.
 */
tccd_status tccd_init(tccd_db *db, const uint8_t *data, size_t size);

#ifndef TCCD_NO_EMBEDDED_DATA
/**
 * Initialize a TCCD v1 database handle using the built-in embedded calendar data.
 */
tccd_status tccd_init_default(tccd_db *db);
#endif

/**
 * Return a pointer to the embedded UTF-8 metadata / author signature bytes,
 * or NULL if the database has no metadata block.
 */
const uint8_t *tccd_metadata(const tccd_db *db, uint16_t *out_len);

/**
 * Look up complete calendar information for a Gregorian date.
 */
tccd_status tccd_from_gregorian(
    const tccd_db *db,
    int16_t year,
    uint8_t month,
    uint8_t day,
    tccd_date *out);

/**
 * Reverse-lookup complete calendar information for a lunar date.
 */
tccd_status tccd_from_lunar(
    const tccd_db *db,
    int16_t year,
    uint8_t month,
    uint8_t day,
    bool is_leap_month,
    tccd_date *out);

/**
 * Get the Gregorian date of solar term `term_index` (0..23) in Gregorian `year`.
 */
tccd_status tccd_get_solar_term_date(
    const tccd_db *db,
    int16_t year,
    uint8_t term_index,
    tccd_gregorian *out);

/**
 * Get structural summary for a lunar year (`start_year .. end_year`).
 */
tccd_status tccd_get_lunar_year_info(
    const tccd_db *db,
    int16_t lunar_year,
    tccd_lunar_year_info *out);

#ifdef __cplusplus
}
#endif

#endif /* TCCD_H */
