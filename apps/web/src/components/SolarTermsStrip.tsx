import { useMemo } from "react";
import {
  Button,
  Card,
  Flex,
  Heading,
  SimpleGrid,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  getSolarTermName,
  type CalendarDatabase,
  type CalendarDate,
  type Locale,
} from "traditional-chinese-calendar-database";

interface SolarTermsStripProps {
  db: CalendarDatabase;
  viewYear: number;
  viewMonth: number;
  selectedDate: string;
  locale: Locale;
  onSelectDate: (calDate: CalendarDate) => void;
}

export function SolarTermsStrip({
  db,
  viewYear,
  viewMonth,
  selectedDate,
  locale,
  onSelectDate,
}: SolarTermsStripProps) {
  const terms = useMemo(() => db.getSolarTerms(viewYear), [db, viewYear]);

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
        <Flex align="center" justify="space-between" gap="2">
          <Heading size="sm" fontFamily="heading" color="ink.primary">
            {viewYear} {locale === "zh-Hant" ? "年二十四節氣" : "年二十四节气"}
          </Heading>
          <Text fontSize="xs" color="ink.muted">
            {locale === "zh-Hant" ? "點擊跳轉至節氣當日" : "点击跳转至节气当日"}
          </Text>
        </Flex>
      </Card.Header>
      <Card.Body
        pt="1"
        pb={{ base: "4", md: "5" }}
        px={{ base: "4", md: "5" }}
      >
        <SimpleGrid columns={{ base: 3, sm: 4, md: 6 }} gap="1.5">
          {terms.map((term) => {
            const isSelected = term.date === selectedDate;
            const isInViewMonth = term.gregorian.month === viewMonth;
            const mmdd = `${term.gregorian.month}/${term.gregorian.day}`;
            return (
              <Button
                key={term.index}
                variant="ghost"
                size="sm"
                minW="0"
                w="full"
                h="46px"
                px="2"
                rounded="md"
                borderWidth="1px"
                borderColor={
                  isSelected
                    ? "vermilion.500"
                    : isInViewMonth
                      ? "paper.borderStrong"
                      : "paper.border"
                }
                bg={
                  isSelected
                    ? "vermilion.50"
                    : isInViewMonth
                      ? "paper.hover"
                      : "paper.canvas"
                }
                _hover={{ bg: "paper.hover", borderColor: "vermilion.500" }}
                onClick={() => {
                  const target = db.fromGregorian(
                    term.gregorian.year,
                    term.gregorian.month,
                    term.gregorian.day,
                  );
                  onSelectDate(target);
                }}
              >
                <VStack gap="0.5" w="full">
                  <Text
                    fontSize="xs"
                    fontWeight="600"
                    lineHeight="1.2"
                    color={isSelected ? "vermilion.600" : "ink.primary"}
                  >
                    {getSolarTermName(term.index, locale)}
                  </Text>
                  <Text
                    fontSize="11px"
                    fontFamily="mono"
                    lineHeight="1"
                    color={isSelected ? "vermilion.500" : "ink.muted"}
                  >
                    {mmdd}
                  </Text>
                </VStack>
              </Button>
            );
          })}
        </SimpleGrid>
      </Card.Body>
    </Card.Root>
  );
}
