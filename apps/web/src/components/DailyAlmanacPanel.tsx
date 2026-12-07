import { useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Center,
  Field,
  Flex,
  Grid,
  Heading,
  HStack,
  NumberInput,
  Portal,
  Select,
  Separator,
  SimpleGrid,
  Switch,
  Text,
  VStack,
  createListCollection,
} from "@chakra-ui/react";
import { ArrowRightLeft, Sparkles } from "lucide-react";
import {
  LUNAR_DAY_NAMES,
  LUNAR_MONTH_NAMES,
  getLunarMonthName,
  getSolarTermName,
  getStemBranch,
  getWeekdayName,
  getZodiac,
  type CalendarDatabase,
  type CalendarDate,
  type Locale,
} from "traditional-chinese-calendar-database";

interface DailyAlmanacPanelProps {
  db: CalendarDatabase;
  selected: CalendarDate;
  locale: Locale;
  onSelectDate: (calDate: CalendarDate) => void;
}

function getNextSolarTermInfo(
  db: CalendarDatabase,
  selected: CalendarDate,
): { index: number; date: string; daysUntil: number } | null {
  const { year, month, day } = selected.gregorian;
  const currMs = Date.UTC(year, month - 1, day);

  const candidates = [...db.getSolarTerms(year)];
  if (year < db.range.endYear) {
    candidates.push(db.getSolarTerms(year + 1)[0]!);
  }

  for (const term of candidates) {
    const tMs = Date.UTC(
      term.gregorian.year,
      term.gregorian.month - 1,
      term.gregorian.day,
    );
    if (tMs > currMs) {
      return {
        index: term.index,
        date: term.date,
        daysUntil: Math.round((tMs - currMs) / 86_400_000),
      };
    }
  }
  return null;
}

export function DailyAlmanacPanel({
  db,
  selected,
  locale,
  onSelectDate,
}: DailyAlmanacPanelProps) {
  const isHant = locale === "zh-Hant";
  const { lunar, gregorian } = selected;
  const stemBranch = getStemBranch(lunar.year);
  const zodiac = getZodiac(lunar.year, locale);
  const leapPrefix = lunar.isLeapMonth ? (isHant ? "閏" : "闰") : "";
  const lunarMonthDay = `${leapPrefix}${getLunarMonthName(lunar.month, locale)}${LUNAR_DAY_NAMES[lunar.day - 1]!}`;

  const yearInfo = useMemo(() => {
    if (lunar.year < db.range.startYear || lunar.year > db.range.endYear) {
      return null;
    }
    return db.getLunarYearInfo(lunar.year);
  }, [db, lunar.year]);

  const monthSegments = useMemo(() => {
    if (!yearInfo) return [];
    const segs: Array<{
      label: string;
      month: number;
      isLeap: boolean;
      days: number;
    }> = [];
    const shortLabel = (m: number) =>
      m === 1 ? "正" : m === 11 ? "冬" : m === 12 ? (isHant ? "臘" : "腊") : `${m}`;
    let k = 0;
    for (let m = 1; m <= 12; m++) {
      segs.push({
        label: shortLabel(m),
        month: m,
        isLeap: false,
        days: yearInfo.monthDays[k++]!,
      });
      if (yearInfo.leapMonth === m) {
        segs.push({
          label: `${isHant ? "閏" : "闰"}${shortLabel(m)}`,
          month: m,
          isLeap: true,
          days: yearInfo.monthDays[k++]!,
        });
      }
    }
    return segs;
  }, [yearInfo, isHant]);

  const nextTerm = useMemo(
    () =>
      selected.solarTerm === null ? getNextSolarTermInfo(db, selected) : null,
    [db, selected],
  );

  return (
    <VStack gap="4" align="stretch">
      {/* Main Editorial Almanac Card */}
      <Card.Root
        bg="paper.sheet"
        borderWidth="1px"
        borderColor="paper.border"
        rounded="xl"
        shadow="xs"
        overflow="hidden"
      >
        <Box h="3px" bg="vermilion.500" />
        <Card.Body p={{ base: "4", md: "5" }}>
          <Flex justify="space-between" align="flex-start" gap="3">
            <VStack align="flex-start" gap="1">
              <Text
                fontSize="xs"
                fontFamily="mono"
                color="ink.muted"
                letterSpacing="0.05em"
              >
                {selected.date} · {getWeekdayName(selected.weekday)}
              </Text>
              <Heading
                size="2xl"
                fontFamily="heading"
                fontWeight="700"
                color="ink.primary"
                lineHeight="1.2"
              >
                {lunarMonthDay}
              </Heading>
              <Text fontSize="sm" color="ink.secondary" fontFamily="heading">
                {stemBranch}年 · 肖{zodiac}（{lunar.year}）
              </Text>
            </VStack>

            {/* Vermilion Zodiac Seal */}
            <Center
              w="12"
              h="12"
              rounded="md"
              borderWidth="2px"
              borderColor="vermilion.500"
              color="vermilion.500"
              bg="vermilion.50"
              fontFamily="heading"
              fontSize="2xl"
              fontWeight="700"
              flexShrink={0}
            >
              {zodiac}
            </Center>
          </Flex>

          {/* Solar Term Banner */}
          <Box
            mt="4"
            p="3"
            rounded="lg"
            bg={selected.solarTerm !== null ? "vermilion.50" : "paper.canvas"}
            borderWidth="1px"
            borderColor={
              selected.solarTerm !== null ? "vermilion.100" : "paper.border"
            }
          >
            {selected.solarTerm !== null ? (
              <HStack justify="space-between">
                <HStack gap="2">
                  <Sparkles size={15} color="#B83B2A" />
                  <Text fontSize="sm" fontWeight="600" color="vermilion.600">
                    {isHant ? "今日節氣" : "今日节气"}：
                    {getSolarTermName(selected.solarTerm, locale)}
                  </Text>
                </HStack>
                <Badge
                  size="xs"
                  bg="vermilion.500"
                  color="paper.sheet"
                  fontFamily="mono"
                >
                  #{selected.solarTerm}
                </Badge>
              </HStack>
            ) : nextTerm ? (
              <Flex justify="space-between" align="center" fontSize="xs">
                <Text color="ink.secondary">
                  {isHant ? "距下個節氣" : "距下个节气"}{" "}
                  <Text as="span" fontWeight="600" color="ink.primary">
                    {getSolarTermName(
                      nextTerm.index as Parameters<typeof getSolarTermName>[0],
                      locale,
                    )}
                  </Text>{" "}
                  ({nextTerm.date})
                </Text>
                <Badge
                  size="xs"
                  bg="paper.subtle"
                  color="ink.primary"
                  fontFamily="mono"
                >
                  {nextTerm.daysUntil} 天
                </Badge>
              </Flex>
            ) : (
              <Text fontSize="xs" color="ink.muted">
                {gregorian.year} {isHant ? "年末邊界日期" : "年末边界日期"}
              </Text>
            )}
          </Box>

          {/* Lunar Year Structure */}
          {yearInfo && (
            <>
              <Separator my="4" borderColor="paper.border" />
              <VStack align="stretch" gap="3">
                <Flex justify="space-between" align="center">
                  <Text fontSize="xs" fontWeight="600" color="ink.secondary">
                    {stemBranch}年（{yearInfo.lunarYear}）
                    {isHant ? "曆法結構" : "历法结构"}
                  </Text>
                  <HStack gap="1.5">
                    {yearInfo.leapMonth !== null && (
                      <Badge size="xs" bg="vermilion.50" color="vermilion.500">
                        {isHant ? "閏" : "闰"}
                        {yearInfo.leapMonth}月
                      </Badge>
                    )}
                    <Badge
                      size="xs"
                      bg="paper.subtle"
                      color="ink.secondary"
                      fontFamily="mono"
                    >
                      {yearInfo.totalDays}天
                    </Badge>
                  </HStack>
                </Flex>

                <Flex justify="space-between" fontSize="xs" color="ink.secondary">
                  <Text>
                    {isHant ? "春節（正月初一）" : "春节（正月初一）"}
                  </Text>
                  <Text fontFamily="mono" color="ink.primary">
                    {yearInfo.springFestival}
                  </Text>
                </Flex>

                {/* Clickable 12/13 lunar months strip */}
                <SimpleGrid columns={monthSegments.length > 12 ? 7 : 6} gap="1">
                  {monthSegments.map((seg) => {
                    const isCurrentMonth =
                      seg.month === lunar.month &&
                      seg.isLeap === lunar.isLeapMonth;
                    return (
                      <Button
                        key={`${seg.month}-${seg.isLeap}`}
                        variant="ghost"
                        minW="0"
                        w="full"
                        h="42px"
                        px="0.5"
                        py="1"
                        rounded="md"
                        borderWidth="1px"
                        borderColor={
                          isCurrentMonth
                            ? "vermilion.500"
                            : seg.isLeap
                              ? "vermilion.100"
                              : "paper.border"
                        }
                        bg={
                          isCurrentMonth
                            ? "vermilion.50"
                            : seg.days === 30
                              ? "paper.canvas"
                              : "paper.sheet"
                        }
                        _hover={{
                          bg: "paper.hover",
                          borderColor: "vermilion.500",
                        }}
                        onClick={() => {
                          try {
                            onSelectDate(
                              db.fromLunar(
                                yearInfo.lunarYear,
                                seg.month,
                                1,
                                seg.isLeap,
                              ),
                            );
                          } catch {
                            // Trailing boundary month outside dataset range
                          }
                        }}
                      >
                        <VStack gap="0">
                          <Text
                            fontSize="11px"
                            lineHeight="1.2"
                            fontWeight={isCurrentMonth ? "700" : "500"}
                            color={
                              isCurrentMonth || seg.isLeap
                                ? "vermilion.600"
                                : "ink.primary"
                            }
                          >
                            {seg.label}
                          </Text>
                          <Text
                            fontSize="9px"
                            lineHeight="1.1"
                            fontFamily="mono"
                            color="ink.muted"
                          >
                            {seg.days}
                          </Text>
                        </VStack>
                      </Button>
                    );
                  })}
                </SimpleGrid>
              </VStack>
            </>
          )}
        </Card.Body>
      </Card.Root>

      {/* Reverse Lookup Card: keyed by selected.date to reset cleanly without useEffect */}
      <LunarLookupCard
        key={selected.date}
        db={db}
        initialLunar={lunar}
        locale={locale}
        onSelectDate={onSelectDate}
      />
    </VStack>
  );
}

interface LunarLookupCardProps {
  db: CalendarDatabase;
  initialLunar: CalendarDate["lunar"];
  locale: Locale;
  onSelectDate: (calDate: CalendarDate) => void;
}

function LunarLookupCard({
  db,
  initialLunar,
  locale,
  onSelectDate,
}: LunarLookupCardProps) {
  const isHant = locale === "zh-Hant";
  const [lunarYearInput, setLunarYearInput] = useState(
    String(initialLunar.year),
  );
  const [lunarMonthInput, setLunarMonthInput] = useState(
    String(initialLunar.month),
  );
  const [lunarDayInput, setLunarDayInput] = useState(String(initialLunar.day));
  const [lunarLeapInput, setLunarLeapInput] = useState(
    initialLunar.isLeapMonth,
  );
  const [lookupError, setLookupError] = useState<string | null>(null);

  const monthCollection = useMemo(
    () =>
      createListCollection({
        items: LUNAR_MONTH_NAMES[locale].map((name, idx) => ({
          label: name,
          value: String(idx + 1),
        })),
      }),
    [locale],
  );

  const dayCollection = useMemo(
    () =>
      createListCollection({
        items: LUNAR_DAY_NAMES.map((name, idx) => ({
          label: name,
          value: String(idx + 1),
        })),
      }),
    [],
  );

  const handleLunarLookup = () => {
    setLookupError(null);
    const y = Number(lunarYearInput);
    const m = Number(lunarMonthInput);
    const d = Number(lunarDayInput);
    try {
      const result = db.fromLunar(y, m, d, lunarLeapInput);
      onSelectDate(result);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : isHant
            ? "無效農曆日期"
            : "无效农历日期",
      );
    }
  };

  return (
    <Card.Root
      bg="paper.sheet"
      borderWidth="1px"
      borderColor="paper.border"
      rounded="xl"
      shadow="xs"
    >
      <Card.Body p={{ base: "4", md: "5" }}>
        <HStack gap="2" mb="3">
          <ArrowRightLeft size={15} color="#B83B2A" />
          <Heading size="sm" fontFamily="heading" color="ink.primary">
            {isHant ? "農曆轉公曆查詢" : "农历转公历查询"}
          </Heading>
        </HStack>

        <VStack align="stretch" gap="3">
          <Grid templateColumns="1.15fr 1fr 1fr" gap="2">
            <Field.Root>
              <Field.Label fontSize="xs" color="ink.secondary">
                {isHant ? "農曆年" : "农历年"}
              </Field.Label>
              <NumberInput.Root
                size="sm"
                w="full"
                min={db.range.startYear - 1}
                max={db.range.endYear}
                value={lunarYearInput}
                onValueChange={(e) => setLunarYearInput(e.value)}
              >
                <NumberInput.Input
                  bg="paper.canvas"
                  borderColor="paper.border"
                />
              </NumberInput.Root>
            </Field.Root>

            <Field.Root>
              <Field.Label fontSize="xs" color="ink.secondary">
                月
              </Field.Label>
              <Select.Root
                collection={monthCollection}
                size="sm"
                value={[lunarMonthInput]}
                onValueChange={(e) => {
                  if (e.value[0]) setLunarMonthInput(e.value[0]);
                }}
              >
                <Select.HiddenSelect />
                <Select.Control>
                  <Select.Trigger bg="paper.canvas" borderColor="paper.border">
                    <Select.ValueText />
                  </Select.Trigger>
                  <Select.IndicatorGroup>
                    <Select.Indicator />
                  </Select.IndicatorGroup>
                </Select.Control>
                <Portal>
                  <Select.Positioner>
                    <Select.Content bg="paper.sheet" borderColor="paper.border">
                      {monthCollection.items.map((item) => (
                        <Select.Item item={item} key={item.value}>
                          {item.label}
                          <Select.ItemIndicator />
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Positioner>
                </Portal>
              </Select.Root>
            </Field.Root>

            <Field.Root>
              <Field.Label fontSize="xs" color="ink.secondary">
                日
              </Field.Label>
              <Select.Root
                collection={dayCollection}
                size="sm"
                value={[lunarDayInput]}
                onValueChange={(e) => {
                  if (e.value[0]) setLunarDayInput(e.value[0]);
                }}
              >
                <Select.HiddenSelect />
                <Select.Control>
                  <Select.Trigger bg="paper.canvas" borderColor="paper.border">
                    <Select.ValueText />
                  </Select.Trigger>
                  <Select.IndicatorGroup>
                    <Select.Indicator />
                  </Select.IndicatorGroup>
                </Select.Control>
                <Portal>
                  <Select.Positioner>
                    <Select.Content
                      bg="paper.sheet"
                      borderColor="paper.border"
                      maxH="240px"
                    >
                      {dayCollection.items.map((item) => (
                        <Select.Item item={item} key={item.value}>
                          {item.label}
                          <Select.ItemIndicator />
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Positioner>
                </Portal>
              </Select.Root>
            </Field.Root>
          </Grid>

          <Flex align="center" justify="space-between">
            <Switch.Root
              size="sm"
              h="9"
              display="inline-flex"
              alignItems="center"
              checked={lunarLeapInput}
              onCheckedChange={(e) => setLunarLeapInput(e.checked)}
            >
              <Switch.HiddenInput />
              <Switch.Control
                bg="paper.borderStrong"
                _checked={{ bg: "vermilion.500" }}
                transform="translateY(1px)"
              >
                <Switch.Thumb bg="paper.sheet" />
              </Switch.Control>
              <Switch.Label
                fontSize="sm"
                lineHeight="1"
                color="ink.secondary"
              >
                {isHant ? "閏月" : "闰月"}
              </Switch.Label>
            </Switch.Root>

            <Button
              size="sm"
              bg="ink.primary"
              color="paper.sheet"
              _hover={{ bg: "vermilion.500" }}
              onClick={handleLunarLookup}
            >
              {isHant ? "跳轉公曆" : "跳转公历"}
            </Button>
          </Flex>

          {lookupError && (
            <Alert.Root status="error" size="sm" rounded="md">
              <Alert.Indicator />
              <Alert.Description fontSize="xs">{lookupError}</Alert.Description>
            </Alert.Root>
          )}
        </VStack>
      </Card.Body>
    </Card.Root>
  );
}
