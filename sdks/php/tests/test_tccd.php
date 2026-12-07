<?php

declare(strict_types=1);

require_once __DIR__ . '/../src/CalendarDatabase.php';

use Tccd\CalendarDatabase;
use Tccd\Constants;
use Tccd\Locale;

$root = dirname(__DIR__, 3);
$vectors = json_decode(file_get_contents($root . '/spec/test-vectors.json'), true, 512, JSON_THROW_ON_ERROR);
$bin = file_get_contents($root . '/' . $vectors['binary']['path']);
assert(strlen($bin) === $vectors['binary']['size']);

$db = CalendarDatabase::fromBytes($bin);
assert(sprintf('0x%08x', $db->crc32) === $vectors['binary']['crc32']);

// Corruption check
$bad = $bin;
$bad[100] = chr(ord($bad[100]) ^ 0xFF);
$caught = false;
try {
    CalendarDatabase::fromBytes($bad);
} catch (InvalidArgumentException) {
    $caught = true;
}
assert($caught);

// Cross-language vectors
foreach ($vectors['dates'] as $v) {
    $g = $v['gregorian'];
    $got = $db->fromGregorian($g['year'], $g['month'], $g['day']);
    assert($got->gregorian->iso() === $v['date']);
    assert($got->weekday === $v['weekday']);
    assert($got->lunar->year === $v['lunar']['year']);
    assert($got->lunar->month === $v['lunar']['month']);
    assert($got->lunar->day === $v['lunar']['day']);
    assert($got->lunar->isLeapMonth === $v['lunar']['isLeapMonth']);
    assert($got->solarTerm === $v['solarTerm']);
    assert(Constants::stemBranch($got->lunar->year) === $v['stemBranch']);
    assert(Constants::zodiac($got->lunar->year, Locale::ZhHant) === $v['zodiac']);

    $back = $db->fromLunar($v['lunar']['year'], $v['lunar']['month'], $v['lunar']['day'], $v['lunar']['isLeapMonth']);
    assert($back->gregorian->iso() === $v['date']);
}

foreach ($vectors['invalidGregorianDates'] as $item) {
    $threw = false;
    try {
        $db->fromGregorian($item['year'], $item['month'], $item['day']);
    } catch (Throwable) {
        $threw = true;
    }
    assert($threw);
}

foreach ($vectors['invalidLunarDates'] as $item) {
    $threw = false;
    try {
        $db->fromLunar($item['year'], $item['month'], $item['day'], $item['isLeapMonth']);
    } catch (Throwable) {
        $threw = true;
    }
    assert($threw);
}

// Formatting check (冬月/腊月/臘月)
$d2025 = $db->fromGregorian(2025, 1, 1);
assert($d2025->lunar->format(Locale::ZhHans) === '甲辰年腊月初二');
assert($d2025->lunar->format(Locale::ZhHant) === '甲辰年臘月初二');
$info = $db->lunarYearInfo(2025);
assert($info->leapMonth === 6 && $info->totalDays === 384);

// Full 73,049-day round-trip
$fh = fopen($root . '/data/intermediate/days.ndjson', 'r');
$count = 0;
while (($line = fgets($fh)) !== false) {
    $rec = json_decode($line, true, 512, JSON_THROW_ON_ERROR);
    [$y, $m, $d] = array_map('intval', explode('-', $rec['date']));
    $got = $db->fromGregorian($y, $m, $d);
    assert($got->weekday === $rec['weekday']);
    assert($got->lunar->year === $rec['lunar']['year']);
    assert($got->lunar->month === $rec['lunar']['month']);
    assert($got->lunar->day === $rec['lunar']['day']);
    assert($got->lunar->isLeapMonth === $rec['lunar']['isLeapMonth']);
    assert($got->solarTerm === $rec['solarTerm']);

    $back = $db->fromLunar($rec['lunar']['year'], $rec['lunar']['month'], $rec['lunar']['day'], $rec['lunar']['isLeapMonth']);
    assert($back->gregorian->iso() === $rec['date']);
    $count++;
}
fclose($fh);
assert($count === 73049);

echo "All PHP SDK tests passed! Verified {$count} days (both directions)\n";
