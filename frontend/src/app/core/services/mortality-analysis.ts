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
    const daysInMonth = date.getUTCDate();

    for (let day = 1; day <= daysInMonth; day++) {
      const monthText = String(month).padStart(2, '0');
      const dayText = String(day).padStart(2, '0');

      days.push(`${monthText}-${dayText}`);
    }
  }

  return days;
}

export function analyzeCityMortality(
  records: DailyDeath[],
  city: string,
): CityMortalityAnalysis {
  const calendarDays = getCalendarDays();

  const cityRecords = records
    .filter((record) => record.city === city)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Calculate trailing 7-day moving averages.
  // February 29 is included in the calculation.
  const movingAverages = new Map<string, number>();

  for (let i = 6; i < cityRecords.length; i++) {
    const window = cityRecords.slice(i - 6, i + 1);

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

    movingAverages.set(cityRecords[i].date, total / 7);
  }

  // Build the 2017–2019 reference band.
  const referenceBand: ReferenceBandPoint[] = calendarDays.map((day) => {
    const values = REFERENCE_YEARS
      .map((year) => movingAverages.get(`${year}-${day}`))
      .filter((value): value is number => value !== undefined);

    return {
      day,
      min: values.length > 0 ? Math.min(...values) : null,
      max: values.length > 0 ? Math.max(...values) : null,
    };
  });

  // Build one line for each year from 2020 onwards.
  const availableYears = [
    ...new Set(
      cityRecords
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
    city,
    referenceYears: REFERENCE_YEARS,
    referenceBand,
    yearlyLines,
  };
}
