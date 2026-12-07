import { useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Card,
  CloseButton,
  Code,
  Drawer,
  Flex,
  Heading,
  HStack,
  Portal,
  Separator,
  SimpleGrid,
  Stat,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Check, Copy } from "lucide-react";
import {
  formatLunarDate,
  getSolarTermName,
  getStemBranch,
  getZodiac,
  type CalendarDate,
  type Locale,
  type SolarTermIndex,
} from "traditional-chinese-calendar-database";
import {
  inspectYearBinary,
  type LoadedCalendar,
} from "../lib/calendar-loader.ts";

interface BinaryInspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  loaded: LoadedCalendar;
  selected: CalendarDate;
  locale: Locale;
}

export function BinaryInspectorDrawer({
  open,
  onClose,
  loaded,
  selected,
  locale,
}: BinaryInspectorDrawerProps) {
  const [copied, setCopied] = useState(false);

  const { db, bytes, fetchMs, parseMs } = loaded;
  const yearCount = db.range.endYear - db.range.startYear + 1;
  const targetYear = selected.gregorian.year;
  const targetMonth = selected.gregorian.month;

  const inspection = useMemo(
    () => inspectYearBinary(bytes, targetYear, db.range.startYear, yearCount),
    [bytes, targetYear, db.range.startYear, yearCount],
  );

  // Decode the 2 solar terms belonging to the selected Gregorian month
  const monthTermDeltas = useMemo(() => {
    const t0 = ((targetMonth - 1) * 2) as SolarTermIndex;
    const t1 = (t0 + 1) as SolarTermIndex;
    return [t0, t1].map((t) => {
      const byteVal = bytes[inspection.solarOffset + (t >> 2)]!;
      const shift = (t & 3) * 2;
      const delta = (byteVal >>> shift) & 0x03;
      const base = inspection.solarBaseDays[t]!;
      return {
        index: t,
        name: getSolarTermName(t, locale),
        base,
        delta,
        day: base + delta,
      };
    });
  }, [bytes, inspection, targetMonth, locale]);

  const jsonOutput = useMemo(() => {
    const payload = {
      ...selected,
      formatted: {
        lunar: formatLunarDate(selected.lunar, locale),
        stemBranch: getStemBranch(selected.lunar.year),
        zodiac: getZodiac(selected.lunar.year, locale),
        solarTerm:
          selected.solarTerm !== null
            ? getSolarTermName(selected.solarTerm, locale)
            : null,
      },
    };
    return JSON.stringify(payload, null, 2);
  }, [selected, locale]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(jsonOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const crcHex = `0x${db.crc32.toString(16).padStart(8, "0")}`;

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(e) => {
        if (!e.open) onClose();
      }}
      size="md"
      placement="end"
    >
      <Portal>
        <Drawer.Backdrop bg="blackAlpha.400" />
        <Drawer.Positioner>
          <Drawer.Content bg="paper.canvas" color="ink.primary">
            <Drawer.Header
              bg="paper.sheet"
              borderBottomWidth="1px"
              borderColor="paper.border"
              py="4"
              px="5"
            >
              <VStack align="flex-start" gap="0.5">
                <Drawer.Title fontFamily="heading" fontSize="lg">
                  TCCD v1 二进制检查器
                </Drawer.Title>
                <Text fontSize="xs" color="ink.muted" fontFamily="mono">
                  calendar.bin · 实时位级解码视图
                </Text>
              </VStack>
              <Drawer.CloseTrigger asChild>
                <CloseButton size="sm" />
              </Drawer.CloseTrigger>
            </Drawer.Header>

            <Drawer.Body py="5" px="5">
              <VStack align="stretch" gap="4">
                {/* Key metrics */}
                <SimpleGrid columns={2} gap="3">
                  <Card.Root
                    bg="paper.sheet"
                    borderWidth="1px"
                    borderColor="paper.border"
                    rounded="xl"
                  >
                    <Card.Body p="4">
                      <Stat.Root size="sm">
                        <Stat.Label fontSize="xs" color="ink.muted">
                          二进制体积
                        </Stat.Label>
                        <Stat.ValueText fontFamily="mono" fontSize="md">
                          {bytes.length} B
                        </Stat.ValueText>
                        <Stat.HelpText fontSize="11px" color="vermilion.500">
                          200 年 · 73,049 天
                        </Stat.HelpText>
                      </Stat.Root>
                    </Card.Body>
                  </Card.Root>

                  <Card.Root
                    bg="paper.sheet"
                    borderWidth="1px"
                    borderColor="paper.border"
                    rounded="xl"
                  >
                    <Card.Body p="4">
                      <Stat.Root size="sm">
                        <Stat.Label fontSize="xs" color="ink.muted">
                          校验 / 解析耗时
                        </Stat.Label>
                        <Stat.ValueText fontFamily="mono" fontSize="md">
                          {parseMs.toFixed(2)} ms
                        </Stat.ValueText>
                        <Stat.HelpText fontSize="11px" fontFamily="mono">
                          fetch {fetchMs.toFixed(1)} ms
                        </Stat.HelpText>
                      </Stat.Root>
                    </Card.Body>
                  </Card.Root>
                </SimpleGrid>

                {/* Header metadata */}
                <Card.Root
                  bg="paper.sheet"
                  borderWidth="1px"
                  borderColor="paper.border"
                  rounded="xl"
                >
                  <Card.Body p="4">
                    <VStack align="stretch" gap="2" fontSize="xs">
                      <Flex justify="space-between" align="center">
                        <Text color="ink.secondary">格式魔数 / 版本</Text>
                        <Code size="xs" bg="paper.subtle" color="ink.primary">
                          TCCD v1
                        </Code>
                      </Flex>
                      <Flex justify="space-between" align="center">
                        <Text color="ink.secondary">IEEE CRC-32 校验和</Text>
                        <Code size="xs" bg="vermilion.50" color="vermilion.600">
                          {crcHex}
                        </Code>
                      </Flex>
                      <Flex justify="space-between" align="center">
                        <Text color="ink.secondary">覆盖范围</Text>
                        <Code size="xs" bg="paper.subtle" color="ink.primary">
                          {db.range.startDate} ~ {db.range.endDate}
                        </Code>
                      </Flex>
                    </VStack>
                  </Card.Body>
                </Card.Root>

                {/* Selected year's 3-byte Lunar entry */}
                <Card.Root
                  bg="paper.sheet"
                  borderWidth="1px"
                  borderColor="paper.border"
                  rounded="xl"
                >
                  <Card.Body p="4">
                    <Flex justify="space-between" align="center" mb="3">
                      <Heading size="xs" fontFamily="heading">
                        {targetYear} 年农历记录（3 字节）
                      </Heading>
                      <Badge
                        size="xs"
                        bg="paper.subtle"
                        color="ink.secondary"
                        fontFamily="mono"
                      >
                        offset {inspection.lunarOffset}
                      </Badge>
                    </Flex>

                    <HStack gap="2" mb="3" wrap="wrap">
                      {inspection.lunarBytesHex.map((hex, i) => (
                        <Code
                          key={i}
                          size="sm"
                          px="2.5"
                          py="1"
                          rounded="md"
                          bg="ink.primary"
                          color="paper.sheet"
                          fontFamily="mono"
                          fontSize="xs"
                        >
                          0x{hex}
                        </Code>
                      ))}
                      <Text fontSize="xs" fontFamily="mono" color="ink.muted">
                        → {inspection.raw24Hex}
                      </Text>
                    </HStack>

                    <VStack align="stretch" gap="2" fontSize="xs">
                      <Flex justify="space-between" align="center">
                        <Text color="ink.secondary">leapMonth (bit 0..3)</Text>
                        <Code size="xs" bg="paper.subtle">
                          {inspection.leapMonth === 0
                            ? "0 (无闰月)"
                            : `${inspection.leapMonth} (闰${inspection.leapMonth}月)`}
                        </Code>
                      </Flex>
                      <Flex justify="space-between" align="center">
                        <Text color="ink.secondary">sfOffset (bit 17..21)</Text>
                        <Code size="xs" bg="paper.subtle">
                          +{inspection.sfOffset} 天 (自 1/21)
                        </Code>
                      </Flex>
                      <Flex justify="space-between" align="center">
                        <Text color="ink.secondary">monthMask (13b)</Text>
                        <Code
                          size="xs"
                          bg="vermilion.50"
                          color="vermilion.600"
                          fontFamily="mono"
                        >
                          0b{inspection.monthMaskBits}
                        </Code>
                      </Flex>
                    </VStack>
                  </Card.Body>
                </Card.Root>

                {/* Selected year's 6-byte Solar Terms block + current month 2-bit decode */}
                <Card.Root
                  bg="paper.sheet"
                  borderWidth="1px"
                  borderColor="paper.border"
                  rounded="xl"
                >
                  <Card.Body p="4">
                    <Flex justify="space-between" align="center" mb="3">
                      <Heading size="xs" fontFamily="heading">
                        {targetYear} 年节气块（6 字节 = 24 × 2b）
                      </Heading>
                      <Badge
                        size="xs"
                        bg="paper.subtle"
                        color="ink.secondary"
                        fontFamily="mono"
                      >
                        offset {inspection.solarOffset}
                      </Badge>
                    </Flex>

                    <HStack gap="1.5" wrap="wrap" mb="3">
                      {inspection.solarBytesHex.map((hex, i) => (
                        <Code
                          key={i}
                          size="sm"
                          px="2.5"
                          py="1"
                          rounded="md"
                          bg="paper.canvas"
                          borderWidth="1px"
                          borderColor="paper.border"
                          fontFamily="mono"
                          fontSize="xs"
                        >
                          0x{hex}
                        </Code>
                      ))}
                    </HStack>

                    <VStack align="stretch" gap="1.5" fontSize="xs">
                      {monthTermDeltas.map((item) => (
                        <Flex
                          key={item.index}
                          justify="space-between"
                          align="center"
                        >
                          <Text color="ink.secondary">
                            {targetMonth}月 · {item.name} (#{item.index})
                          </Text>
                          <Code size="xs" bg="paper.subtle" fontFamily="mono">
                            base {item.base} + Δ{item.delta} = {targetMonth}/
                            {item.day}
                          </Code>
                        </Flex>
                      ))}
                    </VStack>
                  </Card.Body>
                </Card.Root>

                <Separator borderColor="paper.border" />

                {/* Live SDK JSON Output */}
                <Box>
                  <Flex justify="space-between" align="center" mb="2">
                    <Text fontSize="xs" fontWeight="600" color="ink.secondary">
                      db.fromGregorian({selected.gregorian.year},{" "}
                      {selected.gregorian.month}, {selected.gregorian.day})
                    </Text>
                    <Button
                      size="xs"
                      variant="outline"
                      borderColor="paper.border"
                      bg="paper.sheet"
                      onClick={handleCopy}
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      {copied ? "已复制" : "复制 JSON"}
                    </Button>
                  </Flex>
                  <Code
                    display="block"
                    whiteSpace="pre"
                    overflowX="auto"
                    p="3.5"
                    rounded="lg"
                    bg="ink.primary"
                    color="paper.canvas"
                    fontSize="xs"
                    fontFamily="mono"
                    lineHeight="1.6"
                  >
                    {jsonOutput}
                  </Code>
                </Box>
              </VStack>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  );
}
