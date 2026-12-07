import { useMemo } from "react";
import {
  Badge,
  Box,
  Button,
  Card,
  Center,
  Flex,
  Heading,
  HStack,
  SimpleGrid,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  LUNAR_DAY_NAMES,
  getLunarMonthName,
  getSolarTermName,
  getStemBranch,
  type CalendarDatabase,
  type CalendarDate,
  type Locale,
} from "traditional-chinese-calendar-database";

const WEEKDAY_HEADERS = ["日", "一", "二", "三", "四", "五", "六"] as const;

interface MonthGridProps {
  db: CalendarDatabase;
  viewYear: number;
  viewMonth: number;
  selectedDate: string;
  todayIso: string;
  locale: Locale;
  onSelectDate: (calDate: CalendarDate) => void;
}

interface GridCell {
  iso: string;
  inCurrentMonth: boolean;
  calDate: CalendarDate | null;
  gregorianDay: number;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatLunarSubtitle(calDate: CalendarDate, locale: Locale): string {
  const { lunar } = calDate;
  if (lunar.day === 1) {
    const leap = lunar.isLeapMonth ? (locale === "zh-Hant" ? "閏" : "闰") : "";
    return `${leap}${getLunarMonthName(lunar.month, locale)}`;
  }
  return LUNAR_DAY_NAMES[lunar.day - 1]!;
}

export function MonthGrid({
  db,
  viewYear,
  viewMonth,
  selectedDate,
  todayIso,
  locale,
  onSelectDate,
}: MonthGridProps) {
  const { cells, lunarSpanLabel } = useMemo(() => {
    const firstWeekday = new Date(
      Date.UTC(viewYear, viewMonth - 1, 1),
    ).getUTCDay();
    const daysInCurr = getDaysInMonth(viewYear, viewMonth);

    const prevYear = viewMonth === 1 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 1 ? 12 : viewMonth - 1;
    const daysInPrev = getDaysInMonth(prevYear, prevMonth);

    const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;

    const list: GridCell[] = [];

    const safeLookup = (y: number, m: number, d: number): CalendarDate | null => {
      if (y < db.range.startYear || y > db.range.endYear) return null;
      return db.fromGregorian(y, m, d);
    };

    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      const calDate = safeLookup(prevYear, prevMonth, d);
      list.push({
        iso: `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        inCurrentMonth: false,
        calDate,
        gregorianDay: d,
      });
    }

    for (let d = 1; d <= daysInCurr; d++) {
      const calDate = safeLookup(viewYear, viewMonth, d);
      list.push({
        iso: `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        inCurrentMonth: true,
        calDate,
        gregorianDay: d,
      });
    }

    const remaining = 42 - list.length;
    for (let d = 1; d <= remaining; d++) {
      const calDate = safeLookup(nextYear, nextMonth, d);
      list.push({
        iso: `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        inCurrentMonth: false,
        calDate,
        gregorianDay: d,
      });
    }

    // Compute lunar month span shown in this Gregorian month
    const firstCurr = safeLookup(viewYear, viewMonth, 1);
    const lastCurr = safeLookup(viewYear, viewMonth, daysInCurr);
    let span = "";
    if (firstCurr && lastCurr) {
      const leapChar = locale === "zh-Hant" ? "閏" : "闰";
      const fmtM = (c: CalendarDate) =>
        `${c.lunar.isLeapMonth ? leapChar : ""}${getLunarMonthName(c.lunar.month, locale)}`;
      const startM = fmtM(firstCurr);
      const endM = fmtM(lastCurr);
      const sb = getStemBranch(lastCurr.lunar.year);
      span =
        startM === endM
          ? `${sb}年 · ${startM}`
          : `${sb}年 · ${startM} / ${endM}`;
    }

    return { cells: list, lunarSpanLabel: span };
  }, [db, viewYear, viewMonth, locale]);

  return (
    <Card.Root
      bg="paper.sheet"
      borderWidth="1px"
      borderColor="paper.border"
      rounded="xl"
      shadow="xs"
    >
      <Card.Header
        pt={{ base: "4", md: "5" }}
        pb="2"
        px={{ base: "4", md: "5" }}
      >
        <Flex align="baseline" justify="space-between" gap="2" wrap="wrap">
          <HStack gap="2.5" align="baseline">
            <Heading size="lg" fontFamily="heading" color="ink.primary">
              {viewYear} 年 {viewMonth} 月
            </Heading>
            <Text fontSize="xs" color="ink.secondary" fontFamily="heading">
              {lunarSpanLabel}
            </Text>
          </HStack>

          <HStack gap="3" fontSize="11px" color="ink.muted">
            <HStack gap="1">
              <Box w="1.5" h="1.5" rounded="full" bg="vermilion.500" />
              <Text>今日</Text>
            </HStack>
            <HStack gap="1">
              <Box
                w="2.5"
                h="2.5"
                rounded="xs"
                bg="vermilion.50"
                borderWidth="1px"
                borderColor="vermilion.100"
              />
              <Text>{locale === "zh-Hant" ? "節氣" : "节气"}</Text>
            </HStack>
          </HStack>
        </Flex>
      </Card.Header>

      <Card.Body
        pt="1"
        pb={{ base: "4", md: "5" }}
        px={{ base: "3", md: "5" }}
      >
        {/* Weekday header */}
        <SimpleGrid columns={7} gap={{ base: "1", md: "1.5" }} mb="1.5">
          {WEEKDAY_HEADERS.map((label, idx) => {
            const isWeekend = idx === 0 || idx === 6;
            return (
              <Box key={label} textAlign="center" py="1.5">
                <Text
                  fontSize="xs"
                  fontWeight="600"
                  letterSpacing="0.08em"
                  color={isWeekend ? "vermilion.500" : "ink.muted"}
                >
                  {label}
                </Text>
              </Box>
            );
          })}
        </SimpleGrid>

        {/* 6x7 day cells with fixed sub-row heights for strict baseline alignment */}
        <SimpleGrid columns={7} gap={{ base: "1", md: "1.5" }}>
          {cells.map((cell) => {
            const cal = cell.calDate;
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === todayIso;
            const isFirstOfLunarMonth = cal?.lunar.day === 1;
            const isWeekend =
              cal !== null && (cal.weekday === 0 || cal.weekday === 6);

            const termName =
              cal !== null && cal.solarTerm !== null
                ? getSolarTermName(cal.solarTerm, locale)
                : null;
            const lunarLabel = cal ? formatLunarSubtitle(cal, locale) : "";

            return (
              <Button
                key={cell.iso}
                variant="ghost"
                minW="0"
                w="full"
                h={{ base: "62px", md: "74px" }}
                px="1"
                py="1.5"
                rounded="lg"
                position="relative"
                disabled={cal === null}
                bg={isSelected ? "ink.primary" : "transparent"}
                color={
                  isSelected
                    ? "paper.sheet"
                    : cell.inCurrentMonth
                      ? "ink.primary"
                      : "ink.muted"
                }
                opacity={cell.inCurrentMonth || isSelected ? 1 : 0.42}
                borderWidth="1px"
                borderColor={
                  isSelected
                    ? "ink.primary"
                    : isToday
                      ? "vermilion.500"
                      : "transparent"
                }
                _hover={
                  isSelected
                    ? { bg: "ink.primary" }
                    : { bg: "paper.hover", borderColor: "paper.border" }
                }
                _active={{ transform: "scale(0.97)" }}
                transition="all 140ms ease"
                onClick={() => {
                  if (cal) onSelectDate(cal);
                }}
              >
                <VStack gap="1" w="full" align="center" justify="center">
                  {isToday && (
                    <Box
                      position="absolute"
                      top="1.5"
                      right="1.5"
                      w="1.5"
                      h="1.5"
                      rounded="full"
                      bg={isSelected ? "vermilion.100" : "vermilion.500"}
                    />
                  )}

                  <Text
                    fontSize={{ base: "md", md: "lg" }}
                    fontWeight={isSelected || isToday ? "600" : "500"}
                    lineHeight="1"
                    color={
                      isSelected
                        ? "paper.sheet"
                        : isWeekend && cell.inCurrentMonth
                          ? "vermilion.500"
                          : "inherit"
                    }
                  >
                    {cell.gregorianDay}
                  </Text>

                  {/* Fixed 18px sub-row keeps Gregorian numbers horizontally aligned across all cells */}
                  <Center h="18px" w="full" overflow="hidden">
                    {termName ? (
                      <Badge
                        size="xs"
                        px="1.5"
                        h="16px"
                        rounded="sm"
                        bg={isSelected ? "vermilion.500" : "vermilion.50"}
                        color={isSelected ? "paper.sheet" : "vermilion.500"}
                        fontWeight="600"
                        fontSize="10px"
                        lineHeight="16px"
                      >
                        {termName}
                      </Badge>
                    ) : (
                      <Text
                        fontSize="11px"
                        lineHeight="16px"
                        fontWeight={isFirstOfLunarMonth ? "600" : "400"}
                        color={
                          isSelected
                            ? isFirstOfLunarMonth
                              ? "vermilion.100"
                              : "paper.subtle"
                            : isFirstOfLunarMonth
                              ? "vermilion.500"
                              : "ink.secondary"
                        }
                        truncate
                        maxW="full"
                      >
                        {lunarLabel}
                      </Text>
                    )}
                  </Center>
                </VStack>
              </Button>
            );
          })}
        </SimpleGrid>
      </Card.Body>
    </Card.Root>
  );
}
