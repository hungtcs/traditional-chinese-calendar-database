import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Center,
  Container,
  Grid,
  GridItem,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import type {
  CalendarDate,
  Locale,
} from "traditional-chinese-calendar-database";
import {
  loadCalendarData,
  type LoadedCalendar,
} from "./lib/calendar-loader.ts";
import { TopBar } from "./components/TopBar.tsx";
import { MonthGrid } from "./components/MonthGrid.tsx";
import { SolarTermsStrip } from "./components/SolarTermsStrip.tsx";
import { DailyAlmanacPanel } from "./components/DailyAlmanacPanel.tsx";
import { BinaryInspectorDrawer } from "./components/BinaryInspectorDrawer.tsx";

function getClampedToday(startYear: number, endYear: number): {
  year: number;
  month: number;
  day: number;
  iso: string;
} {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  let day = now.getDate();

  if (year < startYear || year > endYear) {
    year = Math.min(Math.max(year, startYear), endYear);
    month = 1;
    day = 1;
  }

  return {
    year,
    month,
    day,
    iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

export function App() {
  const [loaded, setLoaded] = useState<LoadedCalendar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locale, setLocale] = useState<Locale>("zh-Hans");
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const [viewYear, setViewYear] = useState(2025);
  const [viewMonth, setViewMonth] = useState(1);
  const [selected, setSelected] = useState<CalendarDate | null>(null);
  const [todayIso, setTodayIso] = useState("");

  useEffect(() => {
    let active = true;
    loadCalendarData()
      .then((res) => {
        if (!active) return;
        const today = getClampedToday(
          res.db.range.startYear,
          res.db.range.endYear,
        );
        setLoaded(res);
        setTodayIso(today.iso);
        setViewYear(today.year);
        setViewMonth(today.month);
        setSelected(res.db.fromGregorian(today.year, today.month, today.day));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <Center minH="100vh" p="6">
        <Alert.Root status="error" maxW="md" rounded="lg">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>加载二进制日历数据失败</Alert.Title>
            <Alert.Description>{error}</Alert.Description>
          </Alert.Content>
        </Alert.Root>
      </Center>
    );
  }

  if (!loaded || !selected) {
    return (
      <Center minH="100vh">
        <VStack gap="3">
          <Spinner size="md" color="vermilion.500" />
          <Text fontSize="sm" color="ink.muted">
            正在加载 1.8 KB 农历二进制库...
          </Text>
        </VStack>
      </Center>
    );
  }

  const { db } = loaded;

  const handleSelectDate = (calDate: CalendarDate) => {
    setSelected(calDate);
    setViewYear(calDate.gregorian.year);
    setViewMonth(calDate.gregorian.month);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      if (viewYear > db.range.startYear) {
        setViewYear(viewYear - 1);
        setViewMonth(12);
      }
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      if (viewYear < db.range.endYear) {
        setViewYear(viewYear + 1);
        setViewMonth(1);
      }
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const handleGoToday = () => {
    const today = getClampedToday(db.range.startYear, db.range.endYear);
    handleSelectDate(db.fromGregorian(today.year, today.month, today.day));
  };

  return (
    <Box minH="100vh" bg="paper.canvas" pb="12">
      <TopBar
        viewYear={viewYear}
        viewMonth={viewMonth}
        startYear={db.range.startYear}
        endYear={db.range.endYear}
        locale={locale}
        binaryByteLength={loaded.bytes.length}
        onChangeYear={setViewYear}
        onChangeMonth={setViewMonth}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        onGoToday={handleGoToday}
        onChangeLocale={setLocale}
        onOpenInspector={() => setInspectorOpen(true)}
      />

      <Container maxW="7xl" pt={{ base: "4", md: "6" }} px={{ base: "4", md: "6" }}>
        <Grid
          templateColumns={{ base: "1fr", lg: "minmax(0, 1.85fr) minmax(320px, 1fr)" }}
          gap={{ base: "4", md: "6" }}
          alignItems="start"
        >
          <GridItem>
            <VStack gap={{ base: "4", md: "5" }} align="stretch">
              <MonthGrid
                db={db}
                viewYear={viewYear}
                viewMonth={viewMonth}
                selectedDate={selected.date}
                todayIso={todayIso}
                locale={locale}
                onSelectDate={handleSelectDate}
              />

              <SolarTermsStrip
                db={db}
                viewYear={viewYear}
                viewMonth={viewMonth}
                selectedDate={selected.date}
                locale={locale}
                onSelectDate={handleSelectDate}
              />
            </VStack>
          </GridItem>

          <GridItem position={{ lg: "sticky" }} top={{ lg: "84px" }}>
            <DailyAlmanacPanel
              db={db}
              selected={selected}
              locale={locale}
              onSelectDate={handleSelectDate}
            />
          </GridItem>
        </Grid>
      </Container>

      <BinaryInspectorDrawer
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        loaded={loaded}
        selected={selected}
        locale={locale}
      />
    </Box>
  );
}

export default App;
