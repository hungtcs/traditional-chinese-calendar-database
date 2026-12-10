<?php

declare(strict_types=1);

namespace Tccd;

use InvalidArgumentException;
use OutOfRangeException;
use RuntimeException;

enum Locale: string
{
    case ZhHant = 'zh-Hant';
    case ZhHans = 'zh-Hans';
}

final class Constants
{
    public const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
    public const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
    public const WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    public const LUNAR_DAY_NAMES = [
        '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
        '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
        '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
    ];

    public const ZODIACS = [
        'zh-Hant' => ['鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬'],
        'zh-Hans' => ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'],
    ];

    public const LUNAR_MONTH_NAMES = [
        'zh-Hant' => ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '臘月'],
        'zh-Hans' => ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'],
    ];

    public const SOLAR_TERM_NAMES = [
        'zh-Hant' => [
            '小寒', '大寒', '立春', '雨水', '驚蟄', '春分',
            '清明', '穀雨', '立夏', '小滿', '芒種', '夏至',
            '小暑', '大暑', '立秋', '處暑', '白露', '秋分',
            '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
        ],
        'zh-Hans' => [
            '小寒', '大寒', '立春', '雨水', '惊蛰', '春分',
            '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
            '小暑', '大暑', '立秋', '处暑', '白露', '秋分',
            '寒露', '霜降', '立冬', '小雪', '大雪', '冬至',
        ],
    ];

    /** @return array{0: int, 1: int} */
    public static function cycleIndices(int $lunarYear): array
    {
        $stem = (($lunarYear - 4) % 10 + 10) % 10;
        $branch = (($lunarYear - 4) % 12 + 12) % 12;
        return [$stem, $branch];
    }

    public static function stemBranch(int $lunarYear): string
    {
        [$s, $b] = self::cycleIndices($lunarYear);
        return self::HEAVENLY_STEMS[$s] . self::EARTHLY_BRANCHES[$b];
    }

    public static function zodiac(int $lunarYear, Locale $locale = Locale::ZhHant): string
    {
        [, $b] = self::cycleIndices($lunarYear);
        return self::ZODIACS[$locale->value][$b];
    }

    public static function lunarMonthName(int $month, Locale $locale = Locale::ZhHant): string
    {
        return self::LUNAR_MONTH_NAMES[$locale->value][$month - 1];
    }

    public static function solarTermName(int $index, Locale $locale = Locale::ZhHant): string
    {
        return self::SOLAR_TERM_NAMES[$locale->value][$index];
    }
}

final class GregorianDate
{
    public function __construct(
        public readonly int $year,
        public readonly int $month,
        public readonly int $day,
    ) {
    }

    public function iso(): string
    {
        return sprintf('%04d-%02d-%02d', $this->year, $this->month, $this->day);
    }
}

final class LunarDate
{
    public function __construct(
        public readonly int $year,
        public readonly int $month,
        public readonly int $day,
        public readonly bool $isLeapMonth = false,
    ) {
    }

    public function format(Locale $locale = Locale::ZhHant): string
    {
        $leap = $this->isLeapMonth ? ($locale === Locale::ZhHant ? '閏' : '闰') : '';
        return Constants::stemBranch($this->year)
            . '年'
            . $leap
            . Constants::lunarMonthName($this->month, $locale)
            . Constants::LUNAR_DAY_NAMES[$this->day - 1];
    }
}

final class CalendarDate
{
    public function __construct(
        public readonly GregorianDate $gregorian,
        public readonly int $weekday,
        public readonly LunarDate $lunar,
        public readonly int $stemIndex,
        public readonly int $branchIndex,
        public readonly ?int $solarTerm,
    ) {
    }
}

final class LunarYearInfo
{
    /** @param list<int> $monthDays */
    public function __construct(
        public readonly int $lunarYear,
        public readonly GregorianDate $springFestival,
        public readonly ?int $leapMonth,
        public readonly array $monthDays,
        public readonly int $totalDays,
        public readonly int $stemIndex,
        public readonly int $branchIndex,
    ) {
    }
}

final class CalendarDatabase
{
    private const FLAG_HAS_METADATA = 0x01;
    private const HEADER_SIZE = 36;
    private const FOOTER_SIZE = 4;
    private const LUNAR_ENTRY_SIZE = 3;
    private const SOLAR_TERM_ENTRY_SIZE = 6;

    public readonly int $startYear;
    public readonly int $endYear;
    public readonly int $yearCount;
    public readonly int $crc32;
    public readonly string $metadata;

    private string $data;
    private int $preMonth;
    private bool $preIsLeap;
    private int $preDay;
    private int $preMonthLen;
    private int $preNextMonthLen;
    /** @var list<int> */
    private array $solarBaseDays;
    private int $solarOffset;
    private int $minEpochDay;
    private int $maxEpochDay;

    private function __construct(string $raw)
    {
        $len = strlen($raw);
        if ($len < self::HEADER_SIZE + self::FOOTER_SIZE) {
            throw new InvalidArgumentException("Buffer too short ({$len} bytes)");
        }
        if (substr($raw, 0, 4) !== 'TCCD') {
            throw new InvalidArgumentException('Invalid magic bytes');
        }

        $hdr = unpack('Cversion/Cflags/vstartYear/vyearCount/vpreRaw', substr($raw, 4, 8));
        if ($hdr['version'] !== 1) {
            throw new InvalidArgumentException("Unsupported version {$hdr['version']}");
        }
        $flags = $hdr['flags'];
        if (($flags & ~self::FLAG_HAS_METADATA) !== 0) {
            throw new InvalidArgumentException("Unsupported flags {$flags}");
        }
        $yearCount = $hdr['yearCount'];
        if ($yearCount < 1) {
            throw new InvalidArgumentException('Invalid yearCount');
        }

        $metaOffset = self::HEADER_SIZE + $yearCount * (self::LUNAR_ENTRY_SIZE + self::SOLAR_TERM_ENTRY_SIZE);
        $metadata = '';
        $expectedSize = $metaOffset + self::FOOTER_SIZE;
        if (($flags & self::FLAG_HAS_METADATA) !== 0) {
            if ($len < $metaOffset + 2 + self::FOOTER_SIZE) {
                throw new InvalidArgumentException('Buffer too short for metadata header');
            }
            $metaLen = unpack('v', substr($raw, $metaOffset, 2))[1];
            $expectedSize = $metaOffset + 2 + $metaLen + self::FOOTER_SIZE;
            if ($len !== $expectedSize) {
                throw new InvalidArgumentException("Invalid file size {$len}, expected {$expectedSize}");
            }
            $metadata = substr($raw, $metaOffset + 2, $metaLen);
        } elseif ($len !== $expectedSize) {
            throw new InvalidArgumentException("Invalid file size {$len}, expected {$expectedSize}");
        }

        $storedCrc = unpack('V', substr($raw, $len - self::FOOTER_SIZE, 4))[1];
        $computedCrc = crc32(substr($raw, 0, $len - self::FOOTER_SIZE)) & 0xFFFFFFFF;
        if ($storedCrc !== $computedCrc) {
            throw new InvalidArgumentException(
                sprintf('CRC-32 mismatch: stored 0x%08x, computed 0x%08x', $storedCrc, $computedCrc)
            );
        }

        $this->data = $raw;
        $this->startYear = $hdr['startYear'];
        $this->yearCount = $yearCount;
        $this->endYear = $this->startYear + $yearCount - 1;
        $this->crc32 = $storedCrc;
        $this->metadata = $metadata;

        $preRaw = $hdr['preRaw'];
        $this->preMonth = $preRaw & 0x0F;
        $this->preIsLeap = (($preRaw >> 4) & 1) === 1;
        $this->preDay = ($preRaw >> 5) & 0x1F;
        $this->preMonthLen = (($preRaw >> 10) & 1) === 1 ? 30 : 29;
        $this->preNextMonthLen = (($preRaw >> 11) & 1) === 1 ? 30 : 29;

        $this->solarBaseDays = array_values(unpack('C24', substr($raw, 12, 24)));
        $this->solarOffset = self::HEADER_SIZE + $yearCount * self::LUNAR_ENTRY_SIZE;
        $this->minEpochDay = self::daysFromCivil($this->startYear, 1, 1);
        $this->maxEpochDay = self::daysFromCivil($this->endYear, 12, 31);
    }

    private static ?self $defaultInstance = null;

    public static function openDefault(): self
    {
        if (self::$defaultInstance === null) {
            if (!class_exists(CalendarData::class)) {
                require_once __DIR__ . '/CalendarData.php';
            }
            self::$defaultInstance = new self(CalendarData::defaultBytes());
        }
        return self::$defaultInstance;
    }

    public static function fromBytes(string $raw): self
    {
        return new self($raw);
    }

    public static function fromFile(string $path): self
    {
        $raw = file_get_contents($path);
        if ($raw === false) {
            throw new RuntimeException("Failed to read {$path}");
        }
        return new self($raw);
    }

    private static function daysFromCivil(int $y, int $m, int $d): int
    {
        $yr = $y - ($m <= 2 ? 1 : 0);
        $era = intdiv($yr >= 0 ? $yr : $yr - 399, 400);
        $yoe = $yr - $era * 400;
        $mp = $m + ($m > 2 ? -3 : 9);
        $doy = intdiv(153 * $mp + 2, 5) + $d - 1;
        $doe = $yoe * 365 + intdiv($yoe, 4) - intdiv($yoe, 100) + $doy;
        return $era * 146097 + $doe - 719468;
    }

    private static function civilFromDays(int $z): GregorianDate
    {
        $zz = $z + 719468;
        $era = intdiv($zz >= 0 ? $zz : $zz - 146096, 146097);
        $doe = $zz - $era * 146097;
        $yoe = intdiv($doe - intdiv($doe, 1460) + intdiv($doe, 36524) - intdiv($doe, 146096), 365);
        $y = $yoe + $era * 400;
        $doy = $doe - (365 * $yoe + intdiv($yoe, 4) - intdiv($yoe, 100));
        $mp = intdiv(5 * $doy + 2, 153);
        $d = $doy - intdiv(153 * $mp + 2, 5) + 1;
        $m = $mp + ($mp < 10 ? 3 : -9);
        if ($m <= 2) {
            $y++;
        }
        return new GregorianDate($y, $m, $d);
    }

    /** @return array{leapMonth: int, monthMask: int, sfEpochDay: int} */
    private function readLunarEntry(int $year): array
    {
        $idx = $year - $this->startYear;
        if ($idx < 0 || $idx >= $this->yearCount) {
            throw new OutOfRangeException("Year {$year} out of range");
        }
        $off = self::HEADER_SIZE + $idx * self::LUNAR_ENTRY_SIZE;
        $raw24 = ord($this->data[$off])
            | (ord($this->data[$off + 1]) << 8)
            | (ord($this->data[$off + 2]) << 16);

        $leapMonth = $raw24 & 0x0F;
        $monthMask = ($raw24 >> 4) & 0x1FFF;
        $sfOffset = ($raw24 >> 17) & 0x1F;
        $sfEpochDay = self::daysFromCivil($year, 1, 21) + $sfOffset;

        return [
            'leapMonth' => $leapMonth,
            'monthMask' => $monthMask,
            'sfEpochDay' => $sfEpochDay,
        ];
    }

    private static function resolveLunarInYear(int $lunarYear, int $leapMonth, int $monthMask, int $offset): LunarDate
    {
        $remaining = $offset;
        $k = 0;
        for ($m = 1; $m <= 12; $m++) {
            $regDays = (($monthMask >> $k) & 1) === 1 ? 30 : 29;
            $k++;
            if ($remaining < $regDays) {
                return new LunarDate($lunarYear, $m, $remaining + 1, false);
            }
            $remaining -= $regDays;
            if ($leapMonth === $m) {
                $leapDays = (($monthMask >> $k) & 1) === 1 ? 30 : 29;
                $k++;
                if ($remaining < $leapDays) {
                    return new LunarDate($lunarYear, $m, $remaining + 1, true);
                }
                $remaining -= $leapDays;
            }
        }
        throw new OutOfRangeException("Offset {$offset} exceeds lunar year {$lunarYear}");
    }

    private function solarTermDom(int $year, int $termIndex): int
    {
        $idx = $year - $this->startYear;
        $base = $this->solarOffset + $idx * self::SOLAR_TERM_ENTRY_SIZE;
        $b = ord($this->data[$base + ($termIndex >> 2)]);
        $delta = ($b >> (($termIndex & 3) * 2)) & 0x03;
        return $this->solarBaseDays[$termIndex] + $delta;
    }

    private function solarTermForDate(int $year, int $month, int $day): ?int
    {
        $t0 = ($month - 1) * 2;
        if ($this->solarTermDom($year, $t0) === $day) {
            return $t0;
        }
        $t1 = $t0 + 1;
        if ($this->solarTermDom($year, $t1) === $day) {
            return $t1;
        }
        return null;
    }

    public function fromGregorian(int $year, int $month, int $day): CalendarDate
    {
        if ($year < $this->startYear || $year > $this->endYear) {
            throw new OutOfRangeException("Year {$year} out of range");
        }
        if (!checkdate($month, $day, $year)) {
            throw new InvalidArgumentException("Invalid Gregorian date {$year}-{$month}-{$day}");
        }

        $epochDay = self::daysFromCivil($year, $month, $day);
        $curr = $this->readLunarEntry($year);

        if ($epochDay >= $curr['sfEpochDay']) {
            $lunar = self::resolveLunarInYear($year, $curr['leapMonth'], $curr['monthMask'], $epochDay - $curr['sfEpochDay']);
        } elseif ($year === $this->startYear) {
            $daysSinceJan1 = $epochDay - $this->minEpochDay;
            $remainingFirst = $this->preMonthLen - $this->preDay + 1;
            if ($daysSinceJan1 < $remainingFirst) {
                $lunar = new LunarDate($year - 1, $this->preMonth, $this->preDay + $daysSinceJan1, $this->preIsLeap);
            } else {
                $lunar = new LunarDate($year - 1, 12, $daysSinceJan1 - $remainingFirst + 1, false);
            }
        } else {
            $prev = $this->readLunarEntry($year - 1);
            $lunar = self::resolveLunarInYear($year - 1, $prev['leapMonth'], $prev['monthMask'], $epochDay - $prev['sfEpochDay']);
        }

        [$stem, $branch] = Constants::cycleIndices($lunar->year);
        $weekday = (($epochDay + 4) % 7 + 7) % 7;

        return new CalendarDate(
            new GregorianDate($year, $month, $day),
            $weekday,
            $lunar,
            $stem,
            $branch,
            $this->solarTermForDate($year, $month, $day),
        );
    }

    public function fromLunar(int $year, int $month, int $day, bool $isLeapMonth = false): CalendarDate
    {
        if ($month < 1 || $month > 12 || $day < 1 || $day > 30) {
            throw new InvalidArgumentException('Invalid lunar date');
        }

        if ($year === $this->startYear - 1) {
            $remainingFirst = $this->preMonthLen - $this->preDay + 1;
            if ($month === $this->preMonth && $isLeapMonth === $this->preIsLeap) {
                if ($day < $this->preDay || $day > $this->preMonthLen) {
                    throw new OutOfRangeException('Lunar date outside dataset range');
                }
                $epochDay = $this->minEpochDay + ($day - $this->preDay);
            } elseif ($month === 12 && !$isLeapMonth && ($this->preMonth !== 12 || $this->preIsLeap)) {
                if ($day > $this->preNextMonthLen) {
                    throw new InvalidArgumentException('Invalid lunar day');
                }
                $epochDay = $this->minEpochDay + $remainingFirst + $day - 1;
            } else {
                throw new OutOfRangeException('Lunar date outside dataset range');
            }
        } elseif ($year >= $this->startYear && $year <= $this->endYear) {
            $entry = $this->readLunarEntry($year);
            if ($isLeapMonth && $entry['leapMonth'] !== $month) {
                throw new InvalidArgumentException("Lunar year {$year} has no leap month {$month}");
            }
            $offset = 0;
            $k = 0;
            $found = false;
            for ($m = 1; $m <= 12; $m++) {
                $regDays = (($entry['monthMask'] >> $k) & 1) === 1 ? 30 : 29;
                $k++;
                if ($m === $month && !$isLeapMonth) {
                    if ($day > $regDays) {
                        throw new InvalidArgumentException("Month {$month} has {$regDays} days");
                    }
                    $offset += $day - 1;
                    $found = true;
                    break;
                }
                $offset += $regDays;

                if ($entry['leapMonth'] === $m) {
                    $leapDays = (($entry['monthMask'] >> $k) & 1) === 1 ? 30 : 29;
                    $k++;
                    if ($m === $month && $isLeapMonth) {
                        if ($day > $leapDays) {
                            throw new InvalidArgumentException("Leap month {$month} has {$leapDays} days");
                        }
                        $offset += $day - 1;
                        $found = true;
                        break;
                    }
                    $offset += $leapDays;
                }
            }
            if (!$found) {
                throw new InvalidArgumentException('Invalid lunar date');
            }
            $epochDay = $entry['sfEpochDay'] + $offset;
        } else {
            throw new OutOfRangeException("Lunar year {$year} out of range");
        }

        if ($epochDay < $this->minEpochDay || $epochDay > $this->maxEpochDay) {
            throw new OutOfRangeException('Resolved date outside dataset range');
        }

        $g = self::civilFromDays($epochDay);
        return $this->fromGregorian($g->year, $g->month, $g->day);
    }

    public function solarTermDate(int $year, int $termIndex): GregorianDate
    {
        if ($year < $this->startYear || $year > $this->endYear) {
            throw new OutOfRangeException("Year {$year} out of range");
        }
        if ($termIndex < 0 || $termIndex > 23) {
            throw new InvalidArgumentException("Invalid solar term index {$termIndex}");
        }
        return new GregorianDate($year, ($termIndex >> 1) + 1, $this->solarTermDom($year, $termIndex));
    }

    public function lunarYearInfo(int $lunarYear): LunarYearInfo
    {
        $entry = $this->readLunarEntry($lunarYear);
        $count = $entry['leapMonth'] === 0 ? 12 : 13;
        $monthDays = [];
        $total = 0;
        for ($k = 0; $k < $count; $k++) {
            $len = (($entry['monthMask'] >> $k) & 1) === 1 ? 30 : 29;
            $monthDays[] = $len;
            $total += $len;
        }
        [$stem, $branch] = Constants::cycleIndices($lunarYear);
        return new LunarYearInfo(
            $lunarYear,
            self::civilFromDays($entry['sfEpochDay']),
            $entry['leapMonth'] === 0 ? null : $entry['leapMonth'],
            $monthDays,
            $total,
            $stem,
            $branch,
        );
    }
}
