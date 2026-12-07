import { useMemo } from "react";
import {
  Badge,
  Box,
  Button,
  Center,
  Container,
  Flex,
  Heading,
  HStack,
  IconButton,
  Portal,
  SegmentGroup,
  Select,
  Text,
  createListCollection,
} from "@chakra-ui/react";
import { Binary, ChevronLeft, ChevronRight } from "lucide-react";
import type { Locale } from "traditional-chinese-calendar-database";

interface TopBarProps {
  viewYear: number;
  viewMonth: number;
  startYear: number;
  endYear: number;
  locale: Locale;
  binaryByteLength: number;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onGoToday: () => void;
  onChangeLocale: (locale: Locale) => void;
  onOpenInspector: () => void;
}

export function TopBar({
  viewYear,
  viewMonth,
  startYear,
  endYear,
  locale,
  binaryByteLength,
  onChangeYear,
  onChangeMonth,
  onPrevMonth,
  onNextMonth,
  onGoToday,
  onChangeLocale,
  onOpenInspector,
}: TopBarProps) {
  const yearCollection = useMemo(() => {
    const items = [];
    for (let y = startYear; y <= endYear; y++) {
      items.push({ label: `${y} 年`, value: String(y) });
    }
    return createListCollection({ items });
  }, [startYear, endYear]);

  const monthCollection = useMemo(() => {
    const items = Array.from({ length: 12 }, (_, idx) => ({
      label: `${idx + 1} 月`,
      value: String(idx + 1),
    }));
    return createListCollection({ items });
  }, []);

  const canPrev = !(viewYear === startYear && viewMonth === 1);
  const canNext = !(viewYear === endYear && viewMonth === 12);

  return (
    <Box
      bg="paper.sheet"
      borderBottomWidth="1px"
      borderColor="paper.border"
      position="sticky"
      top="0"
      zIndex="10"
    >
      <Container maxW="7xl" py="3" px={{ base: "4", md: "6" }}>
        <Flex align="center" justify="space-between" gap="3" wrap="wrap">
          {/* Brand mark */}
          <HStack gap="3">
            <Center
              w="9"
              h="9"
              rounded="md"
              bg="vermilion.500"
              color="paper.sheet"
              fontFamily="heading"
              fontSize="lg"
              fontWeight="700"
              flexShrink={0}
            >
              {locale === "zh-Hant" ? "曆" : "历"}
            </Center>
            <Box>
              <Heading
                size="md"
                fontFamily="heading"
                fontWeight="700"
                color="ink.primary"
                lineHeight="1.2"
              >
                {locale === "zh-Hant" ? "中國農曆萬年曆" : "中国农历万年历"}
              </Heading>
              <Text fontSize="xs" color="ink.muted" fontFamily="mono">
                HKO {startYear}–{endYear}
              </Text>
            </Box>
          </HStack>

          {/* Month navigation — all controls strictly size="sm" (36px) */}
          <HStack gap="2" flexWrap="wrap">
            <IconButton
              aria-label={locale === "zh-Hant" ? "上一月" : "上一月"}
              size="sm"
              variant="outline"
              borderColor="paper.border"
              bg="paper.sheet"
              color="ink.primary"
              _hover={{ bg: "paper.hover" }}
              disabled={!canPrev}
              onClick={onPrevMonth}
            >
              <ChevronLeft size={16} />
            </IconButton>

            <Select.Root
              collection={yearCollection}
              size="sm"
              w="116px"
              value={[String(viewYear)]}
              onValueChange={(e) => {
                const next = Number(e.value[0]);
                if (!Number.isNaN(next)) onChangeYear(next);
              }}
            >
              <Select.HiddenSelect />
              <Select.Control>
                <Select.Trigger
                  bg="paper.sheet"
                  borderColor="paper.border"
                  color="ink.primary"
                >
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
                    maxH="280px"
                  >
                    {yearCollection.items.map((item) => (
                      <Select.Item item={item} key={item.value}>
                        {item.label}
                        <Select.ItemIndicator />
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Positioner>
              </Portal>
            </Select.Root>

            <Select.Root
              collection={monthCollection}
              size="sm"
              w="92px"
              value={[String(viewMonth)]}
              onValueChange={(e) => {
                const next = Number(e.value[0]);
                if (!Number.isNaN(next)) onChangeMonth(next);
              }}
            >
              <Select.HiddenSelect />
              <Select.Control>
                <Select.Trigger
                  bg="paper.sheet"
                  borderColor="paper.border"
                  color="ink.primary"
                >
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

            <IconButton
              aria-label={locale === "zh-Hant" ? "下一月" : "下一月"}
              size="sm"
              variant="outline"
              borderColor="paper.border"
              bg="paper.sheet"
              color="ink.primary"
              _hover={{ bg: "paper.hover" }}
              disabled={!canNext}
              onClick={onNextMonth}
            >
              <ChevronRight size={16} />
            </IconButton>

            <Button
              size="sm"
              variant="outline"
              borderColor="paper.border"
              bg="paper.sheet"
              color="ink.primary"
              _hover={{ bg: "paper.hover" }}
              onClick={onGoToday}
            >
              今天
            </Button>
          </HStack>

          {/* Right actions — matched size="sm" (36px) height */}
          <HStack gap="2">
            <SegmentGroup.Root
              size="sm"
              value={locale}
              bg="paper.subtle"
              onValueChange={(e) => {
                if (e.value === "zh-Hans" || e.value === "zh-Hant") {
                  onChangeLocale(e.value);
                }
              }}
            >
              <SegmentGroup.Indicator bg="paper.sheet" shadow="xs" />
              <SegmentGroup.Items
                items={[
                  { value: "zh-Hans", label: "简体" },
                  { value: "zh-Hant", label: "繁體" },
                ]}
              />
            </SegmentGroup.Root>

            <Button
              size="sm"
              variant="outline"
              borderColor="paper.borderStrong"
              bg="paper.sheet"
              color="ink.primary"
              _hover={{ bg: "paper.hover" }}
              onClick={onOpenInspector}
            >
              <Binary size={15} />
              <Text display={{ base: "none", sm: "inline" }}>
                {locale === "zh-Hant" ? "二進制" : "二进制"}
              </Text>
              <Badge
                size="xs"
                bg="vermilion.50"
                color="vermilion.500"
                fontFamily="mono"
                px="1.5"
              >
                {(binaryByteLength / 1024).toFixed(1)} KB
              </Badge>
            </Button>
          </HStack>
        </Flex>
      </Container>
    </Box>
  );
}
