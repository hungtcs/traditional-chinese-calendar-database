/* TCCD v1 C++17 Header-Only Wrapper
 * Exception-free (-fno-exceptions safe), RTTI-free, zero dynamic allocation.
 */
#ifndef TCCD_HPP
#define TCCD_HPP

#include <cstddef>
#include <cstdint>
#include <optional>

#include "tccd.h"

namespace tccd {

class Database {
 public:
  Database() = default;

  tccd_status init(const uint8_t *data, size_t size) noexcept {
    status_ = tccd_init(&db_, data, size);
    return status_;
  }

  static std::optional<Database> from_bytes(const uint8_t *data,
                                            size_t size) noexcept {
    Database db;
    if (db.init(data, size) != TCCD_OK) {
      return std::nullopt;
    }
    return db;
  }

#ifndef TCCD_NO_EMBEDDED_DATA
  static std::optional<Database> open_default() noexcept {
    Database db;
    db.status_ = tccd_init_default(&db.db_);
    if (db.status_ != TCCD_OK) {
      return std::nullopt;
    }
    return db;
  }
#endif

  bool is_valid() const noexcept { return status_ == TCCD_OK; }
  tccd_status status() const noexcept { return status_; }
  uint16_t start_year() const noexcept { return db_.start_year; }
  uint16_t end_year() const noexcept { return db_.end_year; }
  uint32_t crc32() const noexcept { return db_.crc32; }
  const uint8_t *metadata(uint16_t *out_len = nullptr) const noexcept {
    return tccd_metadata(&db_, out_len);
  }

  std::optional<tccd_date> from_gregorian(int16_t year, uint8_t month,
                                          uint8_t day) const noexcept {
    if (!is_valid()) return std::nullopt;
    tccd_date out{};
    if (tccd_from_gregorian(&db_, year, month, day, &out) != TCCD_OK) {
      return std::nullopt;
    }
    return out;
  }

  std::optional<tccd_date> from_lunar(int16_t year, uint8_t month, uint8_t day,
                                      bool is_leap_month = false) const noexcept {
    if (!is_valid()) return std::nullopt;
    tccd_date out{};
    if (tccd_from_lunar(&db_, year, month, day, is_leap_month, &out) != TCCD_OK) {
      return std::nullopt;
    }
    return out;
  }

  std::optional<tccd_gregorian> solar_term_date(
      int16_t year, uint8_t term_index) const noexcept {
    if (!is_valid()) return std::nullopt;
    tccd_gregorian out{};
    if (tccd_get_solar_term_date(&db_, year, term_index, &out) != TCCD_OK) {
      return std::nullopt;
    }
    return out;
  }

  std::optional<tccd_lunar_year_info> lunar_year_info(
      int16_t lunar_year) const noexcept {
    if (!is_valid()) return std::nullopt;
    tccd_lunar_year_info out{};
    if (tccd_get_lunar_year_info(&db_, lunar_year, &out) != TCCD_OK) {
      return std::nullopt;
    }
    return out;
  }

  const tccd_db &raw() const noexcept { return db_; }

 private:
  tccd_db db_{};
  tccd_status status_ = TCCD_ERR_NULL;
};

}  // namespace tccd

#endif  // TCCD_HPP
