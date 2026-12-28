import { DailyDeath } from './death-data';

export interface MortalityPoint {
  day: string;
  value: number | null;
}

export interface ReferenceBandPoint {
  day: string;
  min: number | null;
  max: number | null;
}

export interface YearlyMortalityLine {
  year: number;
  points: MortalityPoint[];
}

export interface CityMortalityAnalysis {
  city: string;
  referenceYears: number[];
  referenceBand: ReferenceBandPoint[];
  yearlyLines: YearlyMortalityLine[];
}

const REFERENCE_YEARS = [2017, 2018, 2019];

function getCalendarDays(): string[] {
  const days: string[] = [];

  for (let month = 1; month <= 12; month++) {
    const date = new Date(Date.UTC(2021, month, 0));

    for (let day = 1; day <= date.getUTCDate(); day++) {
      days.push(
        `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      );
    }
  }

  return days;
}

function analyzeDailySeries(
  dailyRecords: DailyDeath[],
  label: string,
): CityMortalityAnalysis {
  const calendarDays = getCalendarDays();

  const sortedRecords = [...dailyRecords].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  // Calculate trailing 7-day moving averages.
  // February 29 is included in the calculation.
  const movingAverages = new Map<string, number>();

  for (let i = 6; i < sortedRecords.length; i++) {
    const window = sortedRecords.slice(i - 6, i + 1);

    const firstDate = Date.parse(`${window[0].date}T00:00:00Z`);
    const lastDate = Date.parse(`${window[6].date}T00:00:00Z`);

    const elapsedDays = (lastDate - firstDate) / 86_400_000;

    // Do not calculate an average if a date is missing.
    if (elapsedDays !== 6) {
      continue;
    }

    const total = window.reduce(
      (sum, record) => sum + record.deaths,
      0,
    );

    movingAverages.set(window[6].date, total / 7);
  }

  for (const day of ['02-21', '04-13']) {
  console.log(
    day,
    REFERENCE_YEARS.map(year => ({
      year,
      value: movingAverages.get(`${year}-${day}`),
    }))
  );
}

  // Build the 2017–2019 reference band.
  const referenceBand: ReferenceBandPoint[] = calendarDays.map((day) => {
  const values = REFERENCE_YEARS
    .map((year) => movingAverages.get(`${year}-${day}`))
    .filter((value): value is number => value !== undefined);

  if (values.length < 2) {
    return { day, min: null, max: null };
  }

  return {
    day,
    min: Math.min(...values),
    max: Math.max(...values),
  };
});

  // Build one line for each year from 2020 onwards.
  const availableYears = [
    ...new Set(
      sortedRecords
        .map((record) => Number(record.date.slice(0, 4)))
        .filter((year) => year >= 2020),
    ),
  ].sort((a, b) => a - b);

  const yearlyLines: YearlyMortalityLine[] = availableYears.map((year) => ({
    year,
    points: calendarDays.map((day) => ({
      day,
      value: movingAverages.get(`${year}-${day}`) ?? null,
    })),
  }));

  return {
    city: label,
    referenceYears: REFERENCE_YEARS,
    referenceBand,
    yearlyLines,
  };
}

export function analyzeCityMortality(
  records: DailyDeath[],
  city: string,
): CityMortalityAnalysis {
  const cityRecords = records.filter((record) => record.city === city);

  return analyzeDailySeries(cityRecords, city);
}

export function analyzeCombinedMortality(
  records: DailyDeath[],
  cities: string[],
): CityMortalityAnalysis {
  const recordsByDate = new Map<string, Map<string, number>>();

  for (const record of records) {
    if (!cities.includes(record.city)) {
      continue;
    }

    if (!recordsByDate.has(record.date)) {
      recordsByDate.set(record.date, new Map<string, number>());
    }

    recordsByDate.get(record.date)!.set(record.city, record.deaths);
  }

  // Include a date only when every selected city has a record.
  const combinedRecords: DailyDeath[] = [];

  for (const [date, cityDeaths] of recordsByDate) {
    if (cities.every((city) => cityDeaths.has(city))) {
      const totalDeaths = cities.reduce(
        (sum, city) => sum + cityDeaths.get(city)!,
        0,
      );

      combinedRecords.push({
        city: 'Combined Mortality',
        date,
        deaths: totalDeaths,
      });
    }
  }

  return analyzeDailySeries(combinedRecords, 'Combined Mortality');
}
