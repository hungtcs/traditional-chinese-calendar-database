use std::fs;
use std::path::PathBuf;
use tccd::{crc32, lunar_month_name, Database, Error, Locale};

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
}

#[test]
fn test_crc32_and_validation() {
    assert_eq!(crc32(b"123456789"), 0xcbf4_3926);

    let bin = fs::read(repo_root().join("data/dist/calendar.bin")).unwrap();
    assert_eq!(bin.len(), 1930);
    let db = Database::from_bytes(&bin).unwrap();
    assert_eq!(db.start_year(), 1901);
    assert_eq!(db.end_year(), 2100);
    assert_eq!(db.crc32(), 0xde5c_52f0);
    assert!(db.metadata().contains("Author: hungtcs"));

    // Built-in embedded database
    let builtin = Database::builtin().unwrap();
    assert_eq!(builtin.crc32(), db.crc32());
    assert_eq!(builtin.metadata(), db.metadata());

    // Tampering with metadata must fail CRC-32
    let mut bad_meta = bin.clone();
    let meta_idx = bad_meta.len() - 8;
    bad_meta[meta_idx] ^= 0x01;
    assert!(matches!(
        Database::from_bytes(&bad_meta),
        Err(Error::CrcMismatch { .. })
    ));

    let mut bad = bin.clone();
    bad[100] ^= 0xff;
    assert!(matches!(
        Database::from_bytes(&bad),
        Err(Error::CrcMismatch { .. })
    ));

    assert_eq!(lunar_month_name(11, Locale::ZhHans), Some("冬月"));
    assert_eq!(lunar_month_name(12, Locale::ZhHans), Some("腊月"));
    assert_eq!(lunar_month_name(12, Locale::ZhHant), Some("臘月"));

    // Invalid dates
    assert_eq!(db.from_gregorian(1900, 12, 31), Err(Error::OutOfRange));
    assert_eq!(db.from_gregorian(2100, 2, 29), Err(Error::InvalidDate));
    assert_eq!(db.from_lunar(2025, 5, 1, true), Err(Error::InvalidDate));
    assert_eq!(db.from_lunar(2025, 2, 30, false), Err(Error::InvalidDate));

    let info = db.lunar_year_info(2025).unwrap();
    assert_eq!(info.leap_month, Some(6));
    assert_eq!(info.total_days, 384);
}

#[test]
fn test_full_73049_days_roundtrip() {
    let bin = fs::read(repo_root().join("data/dist/calendar.bin")).unwrap();
    let db = Database::from_bytes(&bin).unwrap();

    let ndjson = fs::read_to_string(repo_root().join("data/intermediate/days.ndjson")).unwrap();
    let mut count = 0usize;

    for line in ndjson.lines() {
        // Minimal zero-dep parse of known NDJSON schema:
        // {"date":"YYYY-MM-DD","weekday":W,"lunar":{"year":Y,"month":M,"day":D,"isLeapMonth":B},"solarTerm":T}
        let date_str = &line[9..19];
        let gy: i16 = date_str[0..4].parse().unwrap();
        let gm: u8 = date_str[5..7].parse().unwrap();
        let gd: u8 = date_str[8..10].parse().unwrap();

        let wd_pos = line.find("\"weekday\":").unwrap() + 10;
        let wd: u8 = line[wd_pos..wd_pos + 1].parse().unwrap();

        let ly_start = line.find("\"year\":").unwrap() + 7;
        let ly_end = ly_start + line[ly_start..].find(',').unwrap();
        let ly: i16 = line[ly_start..ly_end].parse().unwrap();

        let lm_start = line.find("\"month\":").unwrap() + 8;
        let lm_end = lm_start + line[lm_start..].find(',').unwrap();
        let lm: u8 = line[lm_start..lm_end].parse().unwrap();

        let ld_start = line.find("\"day\":").unwrap() + 6;
        let ld_end = ld_start + line[ld_start..].find(',').unwrap();
        let ld: u8 = line[ld_start..ld_end].parse().unwrap();

        let leap_start = line.find("\"isLeapMonth\":").unwrap() + 14;
        let is_leap = line[leap_start..].starts_with("true");

        let st_start = line.find("\"solarTerm\":").unwrap() + 12;
        let st_end = st_start + line[st_start..].find('}').unwrap();
        let st_str = &line[st_start..st_end];
        let expected_st: Option<u8> = if st_str == "null" {
            None
        } else {
            Some(st_str.parse().unwrap())
        };

        let got = db.from_gregorian(gy, gm, gd).unwrap();
        assert_eq!(got.weekday, wd);
        assert_eq!(got.lunar.year, ly);
        assert_eq!(got.lunar.month, lm);
        assert_eq!(got.lunar.day, ld);
        assert_eq!(got.lunar.is_leap_month, is_leap);
        assert_eq!(got.solar_term, expected_st);

        let back = db.from_lunar(ly, lm, ld, is_leap).unwrap();
        assert_eq!(back.gregorian, got.gregorian);
        count += 1;
    }

    assert_eq!(count, 73049);
}
