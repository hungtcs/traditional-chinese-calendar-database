package tccd

import (
	"encoding/binary"
	"errors"
	"fmt"
	"hash/crc32"
	"os"
	"time"
)

const (
	flagHasMetadata    = 0x01
	headerSize         = 36
	footerSize         = 4
	lunarEntrySize     = 3
	solarTermEntrySize = 6
	NoSolarTerm        = -1
)

var (
	ErrTooShort    = errors.New("tccd: buffer too short")
	ErrBadMagic    = errors.New("tccd: invalid magic bytes")
	ErrBadVersion  = errors.New("tccd: unsupported format version")
	ErrBadFlags    = errors.New("tccd: unsupported flags")
	ErrBadSize     = errors.New("tccd: file size mismatch")
	ErrBadCRC      = errors.New("tccd: CRC-32 checksum mismatch")
	ErrOutOfRange  = errors.New("tccd: date out of dataset range")
	ErrInvalidDate = errors.New("tccd: invalid date")
)

type GregorianDate struct {
	Year  int
	Month int
	Day   int
}

func (g GregorianDate) ISO() string {
	return fmt.Sprintf("%04d-%02d-%02d", g.Year, g.Month, g.Day)
}

type LunarDate struct {
	Year        int
	Month       int
	Day         int
	IsLeapMonth bool
}

type CalendarDate struct {
	Gregorian   GregorianDate
	Weekday     int // 0 = Sunday .. 6 = Saturday
	Lunar       LunarDate
	StemIndex   int
	BranchIndex int
	SolarTerm   int // 0..23 or NoSolarTerm (-1)
}

type SolarTermDate struct {
	Index     int
	Gregorian GregorianDate
}

type LunarYearInfo struct {
	LunarYear      int
	SpringFestival GregorianDate
	LeapMonth      int // 0 if none, 1..12 otherwise
	MonthDays      []int
	TotalDays      int
	StemIndex      int
	BranchIndex    int
}

type Database struct {
	data            []byte
	startYear       int
	endYear         int
	yearCount       int
	crc32           uint32
	metadata        string
	preMonth        int
	preIsLeap       bool
	preDay          int
	preMonthLen     int
	preNextMonthLen int
	solarBaseDays   [24]byte
	lunarOffset     int
	solarOffset     int
	minTime         time.Time
	maxTime         time.Time
}

func Parse(raw []byte) (*Database, error) {
	if len(raw) < headerSize+footerSize {
		return nil, ErrTooShort
	}
	if string(raw[:4]) != "TCCD" {
		return nil, ErrBadMagic
	}
	if raw[4] != 1 {
		return nil, ErrBadVersion
	}
	flags := raw[5]
	if flags&^flagHasMetadata != 0 {
		return nil, ErrBadFlags
	}

	startYear := int(binary.LittleEndian.Uint16(raw[6:8]))
	yearCount := int(binary.LittleEndian.Uint16(raw[8:10]))
	if yearCount < 1 {
		return nil, ErrBadSize
	}

	metaOffset := headerSize + yearCount*(lunarEntrySize+solarTermEntrySize)
	metadata := ""
	expectedSize := metaOffset + footerSize
	if flags&flagHasMetadata != 0 {
		if len(raw) < metaOffset+2+footerSize {
			return nil, ErrBadSize
		}
		metaLen := int(binary.LittleEndian.Uint16(raw[metaOffset : metaOffset+2]))
		expectedSize = metaOffset + 2 + metaLen + footerSize
		if len(raw) != expectedSize {
			return nil, ErrBadSize
		}
		metadata = string(raw[metaOffset+2 : metaOffset+2+metaLen])
	} else if len(raw) != expectedSize {
		return nil, ErrBadSize
	}

	storedCRC := binary.LittleEndian.Uint32(raw[len(raw)-footerSize:])
	computedCRC := crc32.ChecksumIEEE(raw[:len(raw)-footerSize])
	if storedCRC != computedCRC {
		return nil, ErrBadCRC
	}

	dataCopy := make([]byte, len(raw))
	copy(dataCopy, raw)

	preRaw := binary.LittleEndian.Uint16(dataCopy[10:12])
	preMonthLen := 29
	if (preRaw>>10)&1 == 1 {
		preMonthLen = 30
	}
	preNextMonthLen := 29
	if (preRaw>>11)&1 == 1 {
		preNextMonthLen = 30
	}

	db := &Database{
		data:            dataCopy,
		startYear:       startYear,
		yearCount:       yearCount,
		endYear:         startYear + yearCount - 1,
		crc32:           storedCRC,
		metadata:        metadata,
		preMonth:        int(preRaw & 0x0f),
		preIsLeap:       ((preRaw >> 4) & 1) == 1,
		preDay:          int((preRaw >> 5) & 0x1f),
		preMonthLen:     preMonthLen,
		preNextMonthLen: preNextMonthLen,
		lunarOffset:     headerSize,
		solarOffset:     headerSize + yearCount*lunarEntrySize,
		minTime:         time.Date(startYear, 1, 1, 0, 0, 0, 0, time.UTC),
		maxTime:         time.Date(startYear+yearCount-1, 12, 31, 0, 0, 0, 0, time.UTC),
	}
	copy(db.solarBaseDays[:], dataCopy[12:36])
	return db, nil
}

// Default opens the built-in TCCD v1 calendar database embedded in this SDK (1901-2100).
func Default() (*Database, error) {
	return Parse(DefaultCalendarData)
}

func LoadFile(path string) (*Database, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return Parse(raw)
}

func (db *Database) StartYear() int   { return db.startYear }
func (db *Database) EndYear() int     { return db.endYear }
func (db *Database) CRC32() uint32    { return db.crc32 }
func (db *Database) Metadata() string { return db.metadata }

func (db *Database) readLunarEntry(year int) (leapMonth int, monthMask uint32, sf time.Time, err error) {
	idx := year - db.startYear
	if idx < 0 || idx >= db.yearCount {
		return 0, 0, time.Time{}, ErrOutOfRange
	}
	off := db.lunarOffset + idx*lunarEntrySize
	raw24 := uint32(db.data[off]) | (uint32(db.data[off+1]) << 8) | (uint32(db.data[off+2]) << 16)
	leapMonth = int(raw24 & 0x0f)
	monthMask = (raw24 >> 4) & 0x1fff
	sfOffset := int((raw24 >> 17) & 0x1f)
	sf = time.Date(year, 1, 21+sfOffset, 0, 0, 0, 0, time.UTC)
	return leapMonth, monthMask, sf, nil
}

func resolveLunarInYear(lunarYear, leapMonth int, monthMask uint32, offset int) (LunarDate, error) {
	remaining := offset
	k := 0
	for m := 1; m <= 12; m++ {
		regDays := 29
		if (monthMask>>k)&1 == 1 {
			regDays = 30
		}
		k++
		if remaining < regDays {
			return LunarDate{Year: lunarYear, Month: m, Day: remaining + 1, IsLeapMonth: false}, nil
		}
		remaining -= regDays

		if leapMonth == m {
			leapDays := 29
			if (monthMask>>k)&1 == 1 {
				leapDays = 30
			}
			k++
			if remaining < leapDays {
				return LunarDate{Year: lunarYear, Month: m, Day: remaining + 1, IsLeapMonth: true}, nil
			}
			remaining -= leapDays
		}
	}
	return LunarDate{}, ErrOutOfRange
}

func (db *Database) solarTermDOM(year, termIndex int) int {
	idx := year - db.startYear
	base := db.solarOffset + idx*solarTermEntrySize
	b := db.data[base+(termIndex>>2)]
	delta := int((b >> ((termIndex & 3) * 2)) & 0x03)
	return int(db.solarBaseDays[termIndex]) + delta
}

func (db *Database) solarTermForDate(year, month, day int) int {
	t0 := (month - 1) * 2
	if db.solarTermDOM(year, t0) == day {
		return t0
	}
	t1 := t0 + 1
	if db.solarTermDOM(year, t1) == day {
		return t1
	}
	return NoSolarTerm
}

func diffDaysUTC(a, b time.Time) int {
	return int(a.Sub(b) / (24 * time.Hour))
}

func (db *Database) FromGregorian(year, month, day int) (CalendarDate, error) {
	if year < db.startYear || year > db.endYear {
		return CalendarDate{}, ErrOutOfRange
	}
	t := time.Date(year, time.Month(month), day, 0, 0, 0, 0, time.UTC)
	if t.Year() != year || int(t.Month()) != month || t.Day() != day {
		return CalendarDate{}, ErrInvalidDate
	}

	leapMonth, monthMask, sf, err := db.readLunarEntry(year)
	if err != nil {
		return CalendarDate{}, err
	}

	var lunar LunarDate
	if !t.Before(sf) {
		lunar, err = resolveLunarInYear(year, leapMonth, monthMask, diffDaysUTC(t, sf))
		if err != nil {
			return CalendarDate{}, err
		}
	} else if year == db.startYear {
		daysSinceJan1 := diffDaysUTC(t, db.minTime)
		remainingFirst := db.preMonthLen - db.preDay + 1
		if daysSinceJan1 < remainingFirst {
			lunar = LunarDate{
				Year:        year - 1,
				Month:       db.preMonth,
				Day:         db.preDay + daysSinceJan1,
				IsLeapMonth: db.preIsLeap,
			}
		} else {
			lunar = LunarDate{
				Year:        year - 1,
				Month:       12,
				Day:         daysSinceJan1 - remainingFirst + 1,
				IsLeapMonth: false,
			}
		}
	} else {
		pLeap, pMask, pSF, err := db.readLunarEntry(year - 1)
		if err != nil {
			return CalendarDate{}, err
		}
		lunar, err = resolveLunarInYear(year-1, pLeap, pMask, diffDaysUTC(t, pSF))
		if err != nil {
			return CalendarDate{}, err
		}
	}

	stem, branch := CycleIndices(lunar.Year)
	return CalendarDate{
		Gregorian:   GregorianDate{Year: year, Month: month, Day: day},
		Weekday:     int(t.Weekday()),
		Lunar:       lunar,
		StemIndex:   stem,
		BranchIndex: branch,
		SolarTerm:   db.solarTermForDate(year, month, day),
	}, nil
}

func (db *Database) FromLunar(year, month, day int, isLeapMonth bool) (CalendarDate, error) {
	if month < 1 || month > 12 || day < 1 || day > 30 {
		return CalendarDate{}, ErrInvalidDate
	}

	var resolved time.Time
	if year == db.startYear-1 {
		remainingFirst := db.preMonthLen - db.preDay + 1
		if month == db.preMonth && isLeapMonth == db.preIsLeap {
			if day < db.preDay || day > db.preMonthLen {
				return CalendarDate{}, ErrOutOfRange
			}
			resolved = db.minTime.AddDate(0, 0, day-db.preDay)
		} else if month == 12 && !isLeapMonth && (db.preMonth != 12 || db.preIsLeap) {
			if day > db.preNextMonthLen {
				return CalendarDate{}, ErrInvalidDate
			}
			resolved = db.minTime.AddDate(0, 0, remainingFirst+day-1)
		} else {
			return CalendarDate{}, ErrOutOfRange
		}
	} else if year >= db.startYear && year <= db.endYear {
		leapMonth, monthMask, sf, err := db.readLunarEntry(year)
		if err != nil {
			return CalendarDate{}, err
		}
		if isLeapMonth && leapMonth != month {
			return CalendarDate{}, ErrInvalidDate
		}

		offset := 0
		k := 0
		found := false
		for m := 1; m <= 12; m++ {
			regDays := 29
			if (monthMask>>k)&1 == 1 {
				regDays = 30
			}
			k++
			if m == month && !isLeapMonth {
				if day > regDays {
					return CalendarDate{}, ErrInvalidDate
				}
				offset += day - 1
				found = true
				break
			}
			offset += regDays

			if leapMonth == m {
				leapDays := 29
				if (monthMask>>k)&1 == 1 {
					leapDays = 30
				}
				k++
				if m == month && isLeapMonth {
					if day > leapDays {
						return CalendarDate{}, ErrInvalidDate
					}
					offset += day - 1
					found = true
					break
				}
				offset += leapDays
			}
		}
		if !found {
			return CalendarDate{}, ErrInvalidDate
		}
		resolved = sf.AddDate(0, 0, offset)
	} else {
		return CalendarDate{}, ErrOutOfRange
	}

	if resolved.Before(db.minTime) || resolved.After(db.maxTime) {
		return CalendarDate{}, ErrOutOfRange
	}
	return db.FromGregorian(resolved.Year(), int(resolved.Month()), resolved.Day())
}

func (db *Database) SolarTermDate(year, termIndex int) (GregorianDate, error) {
	if year < db.startYear || year > db.endYear {
		return GregorianDate{}, ErrOutOfRange
	}
	if termIndex < 0 || termIndex > 23 {
		return GregorianDate{}, ErrInvalidDate
	}
	return GregorianDate{
		Year:  year,
		Month: (termIndex >> 1) + 1,
		Day:   db.solarTermDOM(year, termIndex),
	}, nil
}

func (db *Database) SolarTerms(year int) ([]SolarTermDate, error) {
	if year < db.startYear || year > db.endYear {
		return nil, ErrOutOfRange
	}
	out := make([]SolarTermDate, 24)
	for t := 0; t < 24; t++ {
		g, _ := db.SolarTermDate(year, t)
		out[t] = SolarTermDate{Index: t, Gregorian: g}
	}
	return out, nil
}

func (db *Database) LunarYearInfo(lunarYear int) (LunarYearInfo, error) {
	leapMonth, monthMask, sf, err := db.readLunarEntry(lunarYear)
	if err != nil {
		return LunarYearInfo{}, err
	}
	monthCount := 12
	if leapMonth != 0 {
		monthCount = 13
	}
	monthDays := make([]int, monthCount)
	total := 0
	for k := 0; k < monthCount; k++ {
		d := 29
		if (monthMask>>k)&1 == 1 {
			d = 30
		}
		monthDays[k] = d
		total += d
	}
	stem, branch := CycleIndices(lunarYear)
	return LunarYearInfo{
		LunarYear:      lunarYear,
		SpringFestival: GregorianDate{Year: sf.Year(), Month: int(sf.Month()), Day: sf.Day()},
		LeapMonth:      leapMonth,
		MonthDays:      monthDays,
		TotalDays:      total,
		StemIndex:      stem,
		BranchIndex:    branch,
	}, nil
}
