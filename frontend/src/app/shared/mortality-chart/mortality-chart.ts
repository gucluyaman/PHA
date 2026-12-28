import {
  AfterViewInit,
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
export class MortalityChart
  implements AfterViewInit, OnChanges, OnDestroy
{
  @Input() analysis: CityMortalityAnalysis | null = null;

  @ViewChild('chartElement')
  private chartElement!: ElementRef<HTMLDivElement>;

  private chart: echarts.ECharts | null = null;
  private resizeObserver: ResizeObserver | null = null;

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
    if (changes['analysis']) {
      this.updateChart();
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.chart?.dispose();
  }

  private updateChart(): void {
    if (!this.chart || !this.analysis) {
      return;
    }

    const analysis = this.analysis;
    
    const days = analysis.referenceBand.map((point) => point.day);

    const lowerValues = analysis.referenceBand.map(
      (point) => point.min,
    );

    const bandValues = analysis.referenceBand.map((point) =>
      point.min !== null && point.max !== null
        ? point.max - point.min
        : null,
    );

    const yearColors: Record<number, string> = {
        2020: '#b8c2d1',
        2021: '#b9a8d8',
        2022: '#d9afc2',
        2023: '#d8c29c',
        2024: '#9fcac2',
        2025: '#9db9df',
        2026: '#e53935',
};

    const series: echarts.SeriesOption[] = [
      {
        name: 'Reference base',
        type: 'line',
        stack: 'reference',
        data: lowerValues,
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
        data: bandValues,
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
        data: line.points.map((point) => point.value),
        symbol: 'none' as const,
        smooth: false,
        connectNulls: false,
        lineStyle: {
          width: 2.5,
          color: yearColors[line.year] ?? '#64748b',
        },
        emphasis: {
          focus: 'series' as const,
        },
      })),
    ];

    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];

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
            html += `<br/>Reference: ${Math.round(reference.min)} – ${Math.round(reference.max)}`;
          }

          for (const line of analysis.yearlyLines) {
            const value = line.points[index]?.value;

            if (value !== null && value !== undefined) {
              html += `<br/>${line.year}: ${Math.round(value)}`;
            }
          }

          return html;
        },
      },

      legend: {
    ...(isMobile
        ? {
            bottom: window.innerHeight > window.innerWidth ? 10 : 5,
            left: 'center',
            orient: 'horizontal',
        }
        : {
            top: 25,
            right: 20,
            orient: 'horizontal',
        }),
    icon: 'roundRect',
    itemWidth: isMobile ? 22 : 30,
    itemHeight: 4,
    itemGap: isMobile
    ? (window.innerHeight > window.innerWidth ? 16 : 10)
    : 14,
    textStyle: {
        color: '#64748b',
        fontSize: isMobile ? 14 : 16,
    },
    data: [
        {
        name: '2017–2019 range',
        icon: 'roundRect',
        itemStyle: {
            color: 'rgba(100, 116, 139, 0.38)',
        },
        },
        ...analysis.yearlyLines.map((line) => ({
        name: String(line.year),
        icon: 'roundRect',
        itemStyle: {
            color: yearColors[line.year] ?? '#64748b',
        },
        })),
    ],
    },

    grid: {
        left: isMobile ? 45 : 55,
        right: isMobile ? 15 : 25,
        top: isMobile ? 15 : 60,
        bottom: isMobile
            ? (window.innerHeight > window.innerWidth ? 130 : 65)
            : 45,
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

                if (isMobile && monthNumber % 2 === 0) return '';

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
                  start: 450,
                  end: 2150,
                  gap: '5%',
                  expandOnClick: true,
                },
              ]
            : analysis.city === 'Gaziantep'
              ? [
                  {
                    start: 65,
                    end: 140,
                    gap: '5%',
                    expandOnClick: true,
                  },
                ]
              : analysis.city === 'Kahramanmaraş'
                ? [
                    {
                      start: 60,
                      end: 1900,
                      gap: '5%',
                      expandOnClick: true,
                    },
                  ]
                : [],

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
