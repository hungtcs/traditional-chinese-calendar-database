package tccd

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

type testVectors struct {
	Binary struct {
		Path      string `json:"path"`
		Size      int    `json:"size"`
		CRC32     string `json:"crc32"`
		StartYear int    `json:"startYear"`
		EndYear   int    `json:"endYear"`
	} `json:"binary"`
	Dates []struct {
		Gregorian struct {
			Year  int `json:"year"`
			Month int `json:"month"`
			Day   int `json:"day"`
		} `json:"gregorian"`
		Date    string `json:"date"`
		Weekday int    `json:"weekday"`
		Lunar   struct {
			Year        int  `json:"year"`
			Month       int  `json:"month"`
			Day         int  `json:"day"`
			IsLeapMonth bool `json:"isLeapMonth"`
		} `json:"lunar"`
		StemBranch string `json:"stemBranch"`
		Zodiac     string `json:"zodiac"`
		SolarTerm  *int   `json:"solarTerm"`
	} `json:"dates"`
	SolarTermsByYear      map[string][]string `json:"solarTermsByYear"`
	InvalidGregorianDates []struct {
		Year  int `json:"year"`
		Month int `json:"month"`
		Day   int `json:"day"`
	} `json:"invalidGregorianDates"`
	InvalidLunarDates []struct {
		Year        int  `json:"year"`
		Month       int  `json:"month"`
		Day         int  `json:"day"`
		IsLeapMonth bool `json:"isLeapMonth"`
	} `json:"invalidLunarDates"`
}

func repoRoot() string {
	return filepath.Join("..", "..")
}

func TestGoSDK(t *testing.T) {
	vecBytes, err := os.ReadFile(filepath.Join(repoRoot(), "spec", "test-vectors.json"))
	if err != nil {
		t.Fatalf("read test-vectors.json: %v", err)
	}
	var vec testVectors
	if err := json.Unmarshal(vecBytes, &vec); err != nil {
		t.Fatalf("unmarshal vectors: %v", err)
	}

	binPath := filepath.Join(repoRoot(), vec.Binary.Path)
	raw, err := os.ReadFile(binPath)
	if err != nil {
		t.Fatalf("read binary: %v", err)
	}
	if len(raw) != vec.Binary.Size {
		t.Fatalf("size = %d, want %d", len(raw), vec.Binary.Size)
	}

	db, err := Parse(raw)
	if err != nil {
		t.Fatalf("Parse failed: %v", err)
	}
	if got := fmt.Sprintf("0x%08x", db.CRC32()); got != vec.Binary.CRC32 {
		t.Fatalf("crc32 = %s, want %s", got, vec.Binary.CRC32)
	}

	// Corruption check
	bad := append([]byte(nil), raw...)
	bad[100] ^= 0xff
	if _, err := Parse(bad); err != ErrBadCRC {
		t.Fatalf("expected ErrBadCRC, got %v", err)
	}

	// Date vectors
	for _, v := range vec.Dates {
		got, err := db.FromGregorian(v.Gregorian.Year, v.Gregorian.Month, v.Gregorian.Day)
		if err != nil {
			t.Fatalf("FromGregorian(%s): %v", v.Date, err)
		}
		wantST := NoSolarTerm
		if v.SolarTerm != nil {
			wantST = *v.SolarTerm
		}
		if got.Gregorian.ISO() != v.Date || got.Weekday != v.Weekday ||
			got.Lunar.Year != v.Lunar.Year || got.Lunar.Month != v.Lunar.Month ||
			got.Lunar.Day != v.Lunar.Day || got.Lunar.IsLeapMonth != v.Lunar.IsLeapMonth ||
			got.SolarTerm != wantST {
			t.Fatalf("mismatch for %s: got %+v", v.Date, got)
		}
		if StemBranch(got.Lunar.Year) != v.StemBranch || Zodiac(got.Lunar.Year, LocaleZhHant) != v.Zodiac {
			t.Fatalf("cycle mismatch for %s", v.Date)
		}

		back, err := db.FromLunar(v.Lunar.Year, v.Lunar.Month, v.Lunar.Day, v.Lunar.IsLeapMonth)
		if err != nil || back != got {
			t.Fatalf("FromLunar reverse mismatch for %s: got %+v err=%v", v.Date, back, err)
		}
	}

	// Solar term vectors
	for yStr, wantDates := range vec.SolarTermsByYear {
		var y int
		fmt.Sscanf(yStr, "%d", &y)
		terms, err := db.SolarTerms(y)
		if err != nil {
			t.Fatalf("SolarTerms(%d): %v", y, err)
		}
		for i, want := range wantDates {
			if terms[i].Gregorian.ISO() != want {
				t.Fatalf("year %d term %d = %s, want %s", y, i, terms[i].Gregorian.ISO(), want)
			}
		}
	}

	// Invalid dates
	for _, bad := range vec.InvalidGregorianDates {
		if _, err := db.FromGregorian(bad.Year, bad.Month, bad.Day); err == nil {
			t.Fatalf("expected error for invalid gregorian %+v", bad)
		}
	}
	for _, bad := range vec.InvalidLunarDates {
		if _, err := db.FromLunar(bad.Year, bad.Month, bad.Day, bad.IsLeapMonth); err == nil {
			t.Fatalf("expected error for invalid lunar %+v", bad)
		}
	}

	// Formatting & LunarYearInfo
	d2025, _ := db.FromGregorian(2025, 1, 1)
	if d2025.Lunar.Format(LocaleZhHans) != "甲辰年腊月初二" || d2025.Lunar.Format(LocaleZhHant) != "甲辰年臘月初二" {
		t.Fatalf("unexpected format: %s", d2025.Lunar.Format(LocaleZhHans))
	}
	info, err := db.LunarYearInfo(2025)
	if err != nil || info.LeapMonth != 6 || info.TotalDays != 384 {
		t.Fatalf("unexpected 2025 LunarYearInfo: %+v err=%v", info, err)
	}
}

func TestFull73049DaysRoundTrip(t *testing.T) {
	db, err := LoadFile(filepath.Join(repoRoot(), "data", "dist", "calendar.bin"))
	if err != nil {
		t.Fatalf("LoadFile: %v", err)
	}

	f, err := os.Open(filepath.Join(repoRoot(), "data", "intermediate", "days.ndjson"))
	if err != nil {
		t.Fatalf("open days.ndjson: %v", err)
	}
	defer f.Close()

	type ndRecord struct {
		Date    string `json:"date"`
		Weekday int    `json:"weekday"`
		Lunar   struct {
			Year        int  `json:"year"`
			Month       int  `json:"month"`
			Day         int  `json:"day"`
			IsLeapMonth bool `json:"isLeapMonth"`
		} `json:"lunar"`
		SolarTerm *int `json:"solarTerm"`
	}

	scanner := bufio.NewScanner(f)
	count := 0
	for scanner.Scan() {
		var rec ndRecord
		if err := json.Unmarshal(scanner.Bytes(), &rec); err != nil {
			t.Fatalf("unmarshal line %d: %v", count+1, err)
		}
		var y, m, d int
		fmt.Sscanf(rec.Date, "%d-%d-%d", &y, &m, &d)

		got, err := db.FromGregorian(y, m, d)
		if err != nil {
			t.Fatalf("FromGregorian(%s): %v", rec.Date, err)
		}
		wantST := NoSolarTerm
		if rec.SolarTerm != nil {
			wantST = *rec.SolarTerm
		}
		if got.Weekday != rec.Weekday || got.Lunar.Year != rec.Lunar.Year ||
			got.Lunar.Month != rec.Lunar.Month || got.Lunar.Day != rec.Lunar.Day ||
			got.Lunar.IsLeapMonth != rec.Lunar.IsLeapMonth || got.SolarTerm != wantST {
			t.Fatalf("mismatch at %s: got %+v", rec.Date, got)
		}

		back, err := db.FromLunar(rec.Lunar.Year, rec.Lunar.Month, rec.Lunar.Day, rec.Lunar.IsLeapMonth)
		if err != nil || back.Gregorian.ISO() != rec.Date {
			t.Fatalf("FromLunar(%s) failed: got %+v err=%v", rec.Date, back, err)
		}
		count++
	}
	if err := scanner.Err(); err != nil {
		t.Fatalf("scanner: %v", err)
	}
	if count != 73049 {
		t.Fatalf("verified %d days, want 73049", count)
	}
}
