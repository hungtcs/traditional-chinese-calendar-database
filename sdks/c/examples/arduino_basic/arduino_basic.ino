/* Arduino / ESP32 basic example for TCCD Chinese Calendar SDK.
 * On AVR boards (e.g. Arduino Uno), define TCCD_USE_PROGMEM in build flags
 * so the 1,840-byte table stays in Flash with ~40 bytes RAM usage.
 */
#include <Arduino.h>
#include <tccd.h>
#include <tccd_data.h>

static tccd_db db;

void setup() {
  Serial.begin(115200);
  while (!Serial) {
  }

  tccd_status st = tccd_init(&db, TCCD_CALENDAR_DATA, TCCD_CALENDAR_DATA_SIZE);
  if (st != TCCD_OK) {
    Serial.print("tccd_init failed: ");
    Serial.println((int)st);
    return;
  }

  tccd_date d;
  if (tccd_from_gregorian(&db, 2025, 7, 25, &d) == TCCD_OK) {
    Serial.print("2025-07-25 -> Lunar ");
    Serial.print(d.lunar.year);
    Serial.print("-");
    if (d.lunar.is_leap_month) {
      Serial.print("Leap ");
    }
    Serial.print(d.lunar.month);
    Serial.print("-");
    Serial.println(d.lunar.day);
  }
}

void loop() {}
