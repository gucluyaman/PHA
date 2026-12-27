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
import { analyzeCityMortality } from './core/services/mortality-analysis';
import { MortalityChart } from './shared/mortality-chart/mortality-chart';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, MortalityChart],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private readonly deathData = inject(DeathData);

  protected readonly records = signal<DailyDeath[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly totalDeaths = computed(() =>
    this.records().reduce((sum, record) => sum + record.deaths, 0),
  );

  protected readonly izmirAnalysis = computed(() => {
    const data = this.records();

    return data.length > 0
      ? analyzeCityMortality(data, 'İzmir')
      : null;
  });

  ngOnInit(): void {
    this.deathData.getDailyDeaths().subscribe({
      next: (data) => {
        this.records.set(data);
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
