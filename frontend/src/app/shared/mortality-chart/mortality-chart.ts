import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
} from '@angular/core';

import * as echarts from 'echarts';

import type { CityMortalityAnalysis } from '../../core/services/mortality-analysis';

@Component({
  selector: 'app-mortality-chart',
  standalone: true,
  templateUrl: './mortality-chart.html',
  styleUrl: './mortality-chart.scss',
})
export class MortalityChart implements AfterViewInit, OnChanges, OnDestroy {
  @Input() analysis: CityMortalityAnalysis | null = null;
  @Input() language: 'en' | 'tr' = 'en';

  constructor(private cdr: ChangeDetectorRef) {}

  @ViewChild('chartElement')
  private chartElement!: ElementRef<HTMLDivElement>;

  private chart: echarts.ECharts | null = null;
  private resizeObserver: ResizeObserver | null = null;

  visibleYears = new Set<number>();
  referenceVisible = true;

  private initializedYears = false;
  private knownYears = new Set<number>();
  private readonly hiddenByDefault = new Set<number>([2023]);

  private readonly latestYearColor = '#e53935';
  //2026: '#475569', // dark slate (used once 2027 data arrives)
  //2022: '#8c564b', // brown Claude önerisi
  // The latest year is always red. An entry here applies once a newer year exists.
  readonly yearColors: Record<number, string> = {
    2020: '#5a8f29', // green
    2021: '#7b52c7', // purple
    2022: '#fa9b42', // pink
    2023: '#b7791f', // ochre
    2024: '#12958e', // teal
    2025: '#2b6cb8', // blue
    2026: '#7a4b32', // brown
  };

  get sortedYearlyLines() {
    return [...(this.analysis?.yearlyLines ?? [])].sort((a, b) => b.year - a.year);
  }

  private get latestYear(): number {
    return Math.max(...(this.analysis?.yearlyLines.map((line) => line.year) ?? []));
  }

  ngAfterViewInit(): void {
    this.chart = echarts.init(this.chartElement.nativeElement);

    this.resizeObserver = new ResizeObserver(() => {
      this.chart?.resize();
      this.updateChart();
    });

    this.resizeObserver.observe(this.chartElement.nativeElement);

    this.updateChart();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['analysis'] || changes['language']) {
      this.updateChart();
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.chart?.dispose();
  }

  isYearVisible(year: number): boolean {
    return this.visibleYears.has(year);
  }

  getYearColor(year: number): string {
    if (year === this.latestYear) {
      return this.latestYearColor;
    }

    return this.yearColors[year] ?? '#64748b';
  }

  toggleYear(year: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    if (checked) {
      this.visibleYears.add(year);
    } else {
      this.visibleYears.delete(year);
    }

    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'year_filter_changed', {
        year: String(year),
        visible: String(checked),
      });
    }

    this.updateChart();
  }

  toggleReference(event: Event): void {
    this.referenceVisible = (event.target as HTMLInputElement).checked;

    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'reference_filter_changed', {
        visible: String(this.referenceVisible),
      });
    }

    this.updateChart();
  }

  private syncVisibleYears(): void {
    if (!this.analysis) {
      return;
    }

    const availableYears = new Set(this.analysis.yearlyLines.map((line) => line.year));

    if (!this.initializedYears) {
      for (const year of availableYears) {
        if (!this.hiddenByDefault.has(year)) {
          this.visibleYears.add(year);
        }
      }

      this.initializedYears = true;
    } else {
      // Remove years that are no longer available.
      for (const year of this.visibleYears) {
        if (!availableYears.has(year)) {
          this.visibleYears.delete(year);
        }
      }

      // Newly available years are visible by default, except the hidden ones.
      for (const year of availableYears) {
        if (!this.knownYears.has(year) && !this.hiddenByDefault.has(year)) {
          this.visibleYears.add(year);
        }
      }
    }

    this.knownYears = availableYears;
  }

  private updateChart(): void {
    if (!this.chart || !this.analysis) {
      return;
    }

    const analysis = this.analysis;

    this.syncVisibleYears();

    this.cdr.markForCheck();

    this.visibleYears = new Set(this.visibleYears);

    const days = analysis.referenceBand.map((point) => point.day);

    const lowerValues = analysis.referenceBand.map((point) => point.min);

    const bandValues = analysis.referenceBand.map((point) =>
      point.min !== null && point.max !== null ? point.max - point.min : null,
    );

    const latestYear = this.latestYear;

    const series: echarts.SeriesOption[] = [
      {
        name: 'Reference base',
        type: 'line',
        stack: 'reference',
        data: this.referenceVisible ? lowerValues : lowerValues.map(() => null),
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: { opacity: 0 },
        silent: true,
        tooltip: { show: false },
      },
      {
        name: '2017–2019 range',
        type: 'line',
        stack: 'reference',
        data: this.referenceVisible ? bandValues : bandValues.map(() => null),
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: {
          color: 'rgba(100, 116, 139, 0.38)',
        },
        silent: true,
      },
      ...analysis.yearlyLines.map((line) => ({
        name: String(line.year),
        type: 'line' as const,
        data: this.visibleYears.has(line.year)
          ? line.points.map((point) => point.value)
          : line.points.map(() => null),
        symbol: 'none' as const,
        smooth: false,
        connectNulls: false,
        // Draw the latest year on top of the others.
        z: line.year === latestYear ? 5 : 3,
        lineStyle: {
          width: line.year === latestYear ? 2 : 1.2,
          color: this.getYearColor(line.year),
          join: 'round' as const,
        },
        emphasis: {
          focus: 'series' as const,
        },
      })),
    ];

    const monthNames =
      this.language === 'tr'
        ? ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
        : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const isMobile = window.innerWidth <= 768;
    // Only a phone held upright is too narrow for all twelve months.
    const isPortraitMobile = isMobile && window.innerHeight > window.innerWidth;

    // The axis breaks exist for the 2023 spike, so they are only needed while 2023 is shown.
    const breakRanges: Record<string, [number, number]> = {
      'Combined Mortality': [900, 2500],
      Gaziantep: [70, 150],
      Kahramanmaraş: [60, 1820],
    };
    const range = this.visibleYears.has(2023) ? breakRanges[analysis.city] : undefined;

    this.chart.setOption(
      {
        animation: false,

        tooltip: {
          trigger: 'axis',
          backgroundColor: '#ffffff',
          borderColor: '#e2e8f0',
          textStyle: {
            color: '#334155',
          },
          formatter: (params: any[]) => {
            const index = params[0]?.dataIndex;

            if (index === undefined) {
              return '';
            }

            const day = days[index];
            const [month, date] = day.split('-');

            const reference = analysis.referenceBand[index];

            let html = `<strong>${date} ${monthNames[Number(month) - 1]}</strong>`;

            if (reference.min !== null && reference.max !== null) {
              html += `<br/>2017–2019: ${Math.round(reference.min)} – ${Math.round(reference.max)}`;
            }

            for (const line of analysis.yearlyLines) {
              if (!this.visibleYears.has(line.year)) {
                continue;
              }

              const value = line.points[index]?.value;

              if (value !== null && value !== undefined) {
                html += `<br/>${line.year}: ${Math.round(value)}`;
              }
            }

            return html;
          },
        },

        grid: {
          left: isMobile ? 0 : 45,
          right: isMobile ? 0 : 5,
          top: 25,
          bottom: 45,
        },

        xAxis: {
          type: 'category',
          data: days,
          boundaryGap: false,
          axisLine: {
            lineStyle: { color: '#e2e8f0' },
          },
          axisTick: {
            show: true,
            inside: true, // çizgi yukarı, grafiğin içine doğru
            length: 6,
            lineStyle: { color: '#94a3b8a5' },
            interval: (_index: number, value: string) => value.endsWith('-01'),
          },
          axisLabel: {
            color: '#64748b',
            fontSize: 12,
            interval: 0,
            formatter: (value: string) => {
              const [month, date] = value.split('-');

              if (date !== '01') return '';

              return isPortraitMobile ? String(Number(month)) : monthNames[Number(month) - 1];
            },
          },
        },

        yAxis: {
          type: 'value',
          scale: true,
          breaks: range ? [{ start: range[0], end: range[1], gap: '6%', expandOnClick: true }] : [],
          breakArea: {
            show: true,
            zigzagAmplitude: 6,
          },
          axisLabel: {
            color: '#64748b',
          },
          splitLine: {
            lineStyle: {
              color: '#edf0f4',
            },
          },
        },

        series,
      },
      // Replace the old option completely, so that removed axis breaks do not linger.
      { notMerge: true },
    );
  }
}
