#include <cassert>
#include <cstdio>

#include "tccd.hpp"
#include "tccd_data.h"

int main() {
  auto db = tccd::Database::from_bytes(TCCD_CALENDAR_DATA,
                                       TCCD_CALENDAR_DATA_SIZE);
  assert(db.has_value());
  assert(db->start_year() == 1901);
  assert(db->end_year() == 2100);

  auto d = db->from_gregorian(2025, 7, 25);
  assert(d.has_value());
  assert(d->lunar.year == 2025 && d->lunar.month == 6 && d->lunar.day == 1 &&
         d->lunar.is_leap_month);

  auto back = db->from_lunar(2025, 6, 1, true);
  assert(back.has_value());
  assert(back->gregorian.year == 2025 && back->gregorian.month == 7 &&
         back->gregorian.day == 25);

  assert(!db->from_lunar(2025, 5, 1, true).has_value());
  assert(!db->from_gregorian(2100, 2, 29).has_value());

  auto info = db->lunar_year_info(2025);
  assert(info.has_value() && info->leap_month == 6 && info->total_days == 384);

  std::printf("All C++17 (-fno-exceptions -fno-rtti) tests passed!\n");
  return 0;
}
