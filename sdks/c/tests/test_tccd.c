#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "tccd.h"
#include "tccd_data.h"

static void test_crc32_standard_vector(void) {
  const uint8_t msg[9] = {'1', '2', '3', '4', '5', '6', '7', '8', '9'};
  assert(tccd_crc32(msg, sizeof(msg)) == 0xcbf43926u);
}

static void test_init_and_errors(void) {
  tccd_db db;
  assert(tccd_init(NULL, TCCD_CALENDAR_DATA, TCCD_CALENDAR_DATA_SIZE) ==
         TCCD_ERR_NULL);
  assert(tccd_init(&db, TCCD_CALENDAR_DATA, 10u) == TCCD_ERR_TOO_SHORT);

  uint8_t copy[TCCD_CALENDAR_DATA_SIZE];
  memcpy(copy, TCCD_CALENDAR_DATA, sizeof(copy));
  copy[0] = 0x00;
  assert(tccd_init(&db, copy, sizeof(copy)) == TCCD_ERR_BAD_MAGIC);

  memcpy(copy, TCCD_CALENDAR_DATA, sizeof(copy));
  copy[4] = 99u;
  assert(tccd_init(&db, copy, sizeof(copy)) == TCCD_ERR_BAD_VERSION);

  memcpy(copy, TCCD_CALENDAR_DATA, sizeof(copy));
  copy[100] ^= 0x01u;
  assert(tccd_init(&db, copy, sizeof(copy)) == TCCD_ERR_BAD_CRC);

  /* Tampering with metadata bytes must also fail CRC-32 */
  memcpy(copy, TCCD_CALENDAR_DATA, sizeof(copy));
  copy[sizeof(copy) - 8u] ^= 0x01u;
  assert(tccd_init(&db, copy, sizeof(copy)) == TCCD_ERR_BAD_CRC);

  assert(tccd_init_default(&db) == TCCD_OK);
  assert(db.start_year == 1901u);
  assert(db.end_year == 2100u);
  assert(db.year_count == 200u);
  assert(db.crc32 == 0xde5c52f0u);
  uint16_t meta_len = 0u;
  const uint8_t *meta = tccd_metadata(&db, &meta_len);
  assert(meta != NULL && meta_len > 0u);
  assert(memcmp(meta, "Author: hungtcs", 15u) == 0);
}

static void test_anchor_dates_and_invalid_queries(const tccd_db *db) {
  tccd_date d, back;

  /* 1901-01-01 = lunar 1900-11-11 (Tuesday) */
  assert(tccd_from_gregorian(db, 1901, 1, 1, &d) == TCCD_OK);
  assert(d.lunar.year == 1900 && d.lunar.month == 11 && d.lunar.day == 11 &&
         !d.lunar.is_leap_month);
  assert(d.weekday == 2 && d.solar_term == TCCD_NO_SOLAR_TERM);
  assert(tccd_from_lunar(db, 1900, 11, 11, false, &back) == TCCD_OK);
  assert(back.gregorian.year == 1901 && back.gregorian.month == 1 &&
         back.gregorian.day == 1);

  /* 2025-07-25 = lunar 2025 leap 6-1 (Friday) */
  assert(tccd_from_gregorian(db, 2025, 7, 25, &d) == TCCD_OK);
  assert(d.lunar.year == 2025 && d.lunar.month == 6 && d.lunar.day == 1 &&
         d.lunar.is_leap_month);
  assert(d.weekday == 5 && d.solar_term == TCCD_NO_SOLAR_TERM);
  assert(tccd_from_lunar(db, 2025, 6, 1, true, &back) == TCCD_OK);
  assert(back.gregorian.year == 2025 && back.gregorian.month == 7 &&
         back.gregorian.day == 25);

  /* 2025-01-05 = 小寒 (index 0) */
  assert(tccd_from_gregorian(db, 2025, 1, 5, &d) == TCCD_OK);
  assert(d.solar_term == 0);
  tccd_gregorian st;
  assert(tccd_get_solar_term_date(db, 2025, 0, &st) == TCCD_OK);
  assert(st.year == 2025 && st.month == 1 && st.day == 5);

  /* 2034-01-01 = lunar 2033 leap 11-11 */
  assert(tccd_from_gregorian(db, 2034, 1, 1, &d) == TCCD_OK);
  assert(d.lunar.year == 2033 && d.lunar.month == 11 && d.lunar.day == 11 &&
         d.lunar.is_leap_month);

  /* 2051-01-01 = Sunday (corrected from HKO typo) */
  assert(tccd_from_gregorian(db, 2051, 1, 1, &d) == TCCD_OK);
  assert(d.weekday == 0);

  /* 2025 lunar year summary */
  tccd_lunar_year_info info;
  assert(tccd_get_lunar_year_info(db, 2025, &info) == TCCD_OK);
  assert(info.spring_festival.year == 2025 &&
         info.spring_festival.month == 1 && info.spring_festival.day == 29);
  assert(info.leap_month == 6 && info.month_count == 13 &&
         info.total_days == 384);

  /* Invalid Gregorian dates */
  assert(tccd_from_gregorian(db, 1900, 12, 31, &d) == TCCD_ERR_OUT_OF_RANGE);
  assert(tccd_from_gregorian(db, 2101, 1, 1, &d) == TCCD_ERR_OUT_OF_RANGE);
  assert(tccd_from_gregorian(db, 2025, 2, 29, &d) == TCCD_ERR_INVALID_DATE);
  assert(tccd_from_gregorian(db, 2100, 2, 29, &d) == TCCD_ERR_INVALID_DATE);

  /* Invalid Lunar dates */
  assert(tccd_from_lunar(db, 2025, 5, 1, true, &d) == TCCD_ERR_INVALID_DATE);
  assert(tccd_from_lunar(db, 2025, 2, 30, false, &d) == TCCD_ERR_INVALID_DATE);
  assert(tccd_from_lunar(db, 1900, 11, 10, false, &d) == TCCD_ERR_OUT_OF_RANGE);
  assert(tccd_from_lunar(db, 2100, 12, 2, false, &d) == TCCD_ERR_OUT_OF_RANGE);
}

static void test_full_ndjson_roundtrip(const tccd_db *db, const char *path) {
  FILE *fp = fopen(path, "r");
  assert(fp != NULL);

  char line[256];
  size_t count = 0;

  while (fgets(line, sizeof(line), fp) != NULL) {
    int gy = 0, gm = 0, gd = 0, wd = 0;
    int ly = 0, lm = 0, ld = 0;
    char leap_buf[8] = {0};
    char st_buf[16] = {0};

    int matched = sscanf(
        line,
        "{\"date\":\"%d-%d-%d\",\"weekday\":%d,"
        "\"lunar\":{\"year\":%d,\"month\":%d,\"day\":%d,"
        "\"isLeapMonth\":%5[a-z]},\"solarTerm\":%15[^}]}",
        &gy, &gm, &gd, &wd, &ly, &lm, &ld, leap_buf, st_buf);
    assert(matched == 9);

    bool expected_leap = (strcmp(leap_buf, "true") == 0);
    int expected_st =
        (strcmp(st_buf, "null") == 0) ? TCCD_NO_SOLAR_TERM : atoi(st_buf);

    tccd_date d;
    assert(tccd_from_gregorian(db, (int16_t)gy, (uint8_t)gm, (uint8_t)gd, &d) ==
           TCCD_OK);
    assert(d.weekday == (uint8_t)wd);
    assert(d.lunar.year == (int16_t)ly);
    assert(d.lunar.month == (uint8_t)lm);
    assert(d.lunar.day == (uint8_t)ld);
    assert(d.lunar.is_leap_month == expected_leap);
    assert(d.solar_term == (int8_t)expected_st);

    tccd_date back;
    assert(tccd_from_lunar(db, (int16_t)ly, (uint8_t)lm, (uint8_t)ld,
                           expected_leap, &back) == TCCD_OK);
    assert(back.gregorian.year == (int16_t)gy &&
           back.gregorian.month == (uint8_t)gm &&
           back.gregorian.day == (uint8_t)gd);

    count++;
  }

  fclose(fp);
  assert(count == 73049u);
  printf("C99 full round-trip verified: %zu days (both directions)\n", count);
}

int main(int argc, char **argv) {
  test_crc32_standard_vector();
  test_init_and_errors();

  tccd_db db;
  assert(tccd_init(&db, TCCD_CALENDAR_DATA, TCCD_CALENDAR_DATA_SIZE) ==
         TCCD_OK);
  test_anchor_dates_and_invalid_queries(&db);

  if (argc > 1) {
    test_full_ndjson_roundtrip(&db, argv[1]);
  }

  printf("All C99 tests passed! sizeof(tccd_db) = %zu bytes\n", sizeof(tccd_db));
  return 0;
}
