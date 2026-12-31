import {
  Component,
  signal,
  computed,
  ChangeDetectionStrategy,
  OnInit,
  inject,
} from '@angular/core';

import { RouterOutlet } from '@angular/router';
import { DeathData, DailyDeath } from './core/services/death-data';
import { analyzeCityMortality, analyzeCombinedMortality } from './core/services/mortality-analysis';
import { MortalityChart } from './shared/mortality-chart/mortality-chart';

declare global {
  interface Window {
    gtag?: (command: 'event', eventName: string, eventParams?: Record<string, string>) => void;
  }
}

function buildSparklinePath(records: DailyDeath[], endDate: string): string {
  const dailyValues = new Map(records.map((record) => [record.date, record.deaths]));

  const end = new Date(`${endDate}T00:00:00Z`);
  const averages: (number | null)[] = [];

  // Calculate 7-day averages for the last 90 days.
  // Six additional days are needed before the visible period.
  for (let offset = -95; offset <= 0; offset++) {
    const windowValues: number[] = [];

    for (let day = offset - 6; day <= offset; day++) {
      const date = new Date(end);
      date.setUTCDate(end.getUTCDate() + day);

      const dateKey = date.toISOString().slice(0, 10);
      const value = dailyValues.get(dateKey);

      if (value === undefined) {
        windowValues.length = 0;
        break;
      }

      windowValues.push(value);
    }

    if (offset >= -89) {
      averages.push(
        windowValues.length === 7 ? windowValues.reduce((sum, value) => sum + value, 0) / 7 : null,
      );
    }
  }

  const validValues = averages.filter((value): value is number => value !== null);

  if (validValues.length < 2) {
    return '';
  }

  const min = Math.min(...validValues);
  const max = Math.max(...validValues);
  const range = max - min || 1;

  let path = '';

  averages.forEach((value, index) => {
    if (value === null) {
      return;
    }

    const x = (index / (averages.length - 1)) * 180;
    const y = 29 - ((value - min) / range) * 23;

    path += `${path && averages[index - 1] !== null ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `;
  });

  return path.trim();
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, MortalityChart],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private readonly deathData = inject(DeathData);

  private trackEvent(eventName: string, params: Record<string, string>): void {
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', eventName, params);
    }
  }

  protected readonly cities = [
    'İstanbul',
    'İzmir',
    'Konya',
    'Gaziantep',
    'Kocaeli',
    'Kahramanmaraş',
    'Denizli',
  ];

  protected readonly records = signal<DailyDeath[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly selectedView = signal('Combined Mortality');
  protected readonly language = signal<'en' | 'tr'>(
    typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('tr')
      ? 'tr'
      : 'en',
  );

  protected toggleLanguage(): void {
    const nextLanguage = this.language() === 'en' ? 'tr' : 'en';

    this.language.set(nextLanguage);

    this.trackEvent('language_changed', {
      language: nextLanguage,
    });
  }

  protected readonly totalDeaths = computed(() =>
    this.records().reduce((sum, record) => sum + record.deaths, 0),
  );

  protected readonly selectedAnalysis = computed(() => {
    const data = this.records();
    const selected = this.selectedView();

    if (data.length === 0) {
      return null;
    }

    if (selected === 'Combined Mortality') {
      return analyzeCombinedMortality(data, this.cities);
    }

    return analyzeCityMortality(data, selected);
  });

  protected readonly miniChartPaths = computed(() => {
    const data = this.records();

    if (data.length === 0) {
      return {} as Record<string, string>;
    }

    // Group records by date.
    const dailyGroups = new Map<string, DailyDeath[]>();

    for (const record of data) {
      const group = dailyGroups.get(record.date) ?? [];
      group.push(record);
      dailyGroups.set(record.date, group);
    }

    // Combined data includes only dates with records for all six cities.
    const combinedRecords: DailyDeath[] = [];

    for (const [date, dayRecords] of dailyGroups) {
      const availableCities = new Set(dayRecords.map((record) => record.city));

      if (this.cities.every((city) => availableCities.has(city))) {
        combinedRecords.push({
          city: 'Combined Mortality',
          date,
          deaths: this.cities.reduce(
            (sum, city) => sum + (dayRecords.find((record) => record.city === city)?.deaths ?? 0),
            0,
          ),
        });
      }
    }

    combinedRecords.sort((a, b) => a.date.localeCompare(b.date));

    // Use one common end date for all seven mini charts.
    const endDate = combinedRecords.at(-1)?.date;

    if (!endDate) {
      return {} as Record<string, string>;
    }

    const paths: Record<string, string> = {};

    paths['Combined Mortality'] = buildSparklinePath(combinedRecords, endDate);

    for (const city of this.cities) {
      const cityRecords = data.filter((record) => record.city === city);

      paths[city] = buildSparklinePath(cityRecords, endDate);
    }

    return paths;
  });

  protected selectView(view: string): void {
    if (this.selectedView() === view) {
      return;
    }

    this.selectedView.set(view);

    this.trackEvent('city_selected', {
      city: view,
    });
  }
  ngOnInit(): void {
    this.deathData.getDailyDeaths().subscribe({
      next: (data) => {
        const latestDate = data
          .map((record) => record.date)
          .sort()
          .at(-1);

        if (latestDate) {
          const cutoff = new Date(`${latestDate}T00:00:00Z`);
          cutoff.setUTCDate(cutoff.getUTCDate() - 2);

          const cutoffDate = cutoff.toISOString().slice(0, 10);

          const stableData = data.filter((record) => record.date < cutoffDate);

          this.records.set(stableData);
        } else {
          this.records.set(data);
        }

        this.loading.set(false);
      },
      error: (err) => {
        console.error('Data loading failed:', err);
        this.error.set('Could not load mortality data.');
        this.loading.set(false);
      },
    });
  }
}
