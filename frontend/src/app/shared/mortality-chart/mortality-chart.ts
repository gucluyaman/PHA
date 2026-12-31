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

  readonly yearColors: Record<number, string> = {
    2015: '#8fa3bf',
    2016: '#a8b5c7',
    2017: '#8c9aaf',
    2018: '#b3a2c7',
    2019: '#c4a6b5',
    2020: '#b8c2d1',
    2021: '#b9a8d8',
    2022: '#d9afc2',
    2023: '#d8c29c',
    2024: '#9fcac2',
    2025: '#9db9df',
    2026: '#e53935',
  };

  get sortedYearlyLines() {
    return [...(this.analysis?.yearlyLines ?? [])].sort((a, b) => b.year - a.year);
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
      // Initially show all available years.
      for (const year of availableYears) {
        this.visibleYears.add(year);
      }

      this.initializedYears = true;
    } else {
      // Remove years that are no longer available.
      for (const year of this.visibleYears) {
        if (!availableYears.has(year)) {
          this.visibleYears.delete(year);
        }
      }

      // Newly available years are visible by default.
      for (const year of availableYears) {
        if (!this.knownYears.has(year)) {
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
        lineStyle: {
          width: 2.5,
          color: this.getYearColor(line.year),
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

    this.chart.setOption({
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
          interval: (index: number, value: string) => {
            if (!value.endsWith('-01')) return false;

            const month = Number(value.split('-')[0]);

            return isMobile ? month % 2 === 1 : true;
          },
        },
        axisLabel: {
          color: '#64748b',
          fontSize: isMobile ? 13 : 12,
          interval: 0,
          formatter: (value: string) => {
            const [month, date] = value.split('-');

            if (date !== '01') return '';

            const monthNumber = Number(month);

            //if (isMobile && monthNumber % 2 === 0) return '';

            return monthNames[monthNumber - 1];
          },
        },
      },

      yAxis: {
        type: 'value',
        scale: true,

        breaks:
          analysis.city === 'Combined Mortality'
            ? [
                {
                  start: 900,
                  end: 2500,
                  gap: '6%',
                  expandOnClick: true,
                },
              ]
            : analysis.city === 'Gaziantep'
              ? [
                  {
                    start: 65,
                    end: 150,
                    gap: '6%',
                    expandOnClick: true,
                  },
                ]
              : analysis.city === 'Kahramanmaraş'
                ? [
                    {
                      start: 50,
                      end: 1820,
                      gap: '6%',
                      expandOnClick: true,
                    },
                  ]
                : [],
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
    });
  }
}
