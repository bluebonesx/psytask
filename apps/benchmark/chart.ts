import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type ChartData,
} from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import van from 'vanjs-core';
const { canvas, h3 } = van.tags;

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  zoomPlugin,
);

const zoomOptions = {
  zoom: {
    wheel: { enabled: true },
    pinch: { enabled: true },
    mode: 'x',
  },
  pan: { enabled: true, mode: 'x' },
  limits: { x: { min: 'original', max: 'original' } },
} as const;
const color = (i: number) => `oklch(0.7 0.15 ${(i * 137.508) % 360})`;
const CHART_CONFIGS: Record<
  string,
  {
    config: Omit<ChartConfiguration, 'data'>;
    data(results: BenchmarkResultMap): ChartData;
  }
> = {
  ['Timing ECDF']: {
    config: {
      type: 'line',
      options: {
        parsing: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        plugins: { zoom: zoomOptions },
        scales: {
          x: {
            type: 'linear',
            title: { display: true, text: 'Duration (ms)' },
            beginAtZero: false,
          },
          y: {
            title: { display: true, text: 'Cumulative proportion' },
            min: 0,
            max: 1,
          },
        },
      },
    },
    data(results) {
      const cases = Object.keys(results);
      if (cases.length === 0) return { datasets: [] };
      return {
        datasets: cases.map((name, i) => {
          const timings = [...results[name]!.timings].sort((a, b) => a - b);
          return {
            label: name,
            data: [
              { x: timings[0]!, y: 0 },
              ...timings.map((x, i) => ({ x, y: (i + 1) / timings.length })),
            ],
            borderColor: color(i),
            borderWidth: 2,
            pointRadius: 0,
            stepped: 'after',
          };
        }),
      };
    },
  },
  ['Timing Distribution']: {
    config: {
      type: 'line',
      options: {
        parsing: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        plugins: { zoom: zoomOptions },
        scales: {
          x: {
            type: 'linear',
            title: { display: true, text: 'Duration (ms)' },
            ticks: { maxTicksLimit: 12 },
          },
          y: {
            title: { display: true, text: 'Proportion of trials (%)' },
            beginAtZero: true,
          },
        },
      },
    },
    data(results) {
      const BIN = 0.5; // ms
      const MAX_BINS = 5000;
      const cases = Object.keys(results);
      const all = [
        ...(function* () {
          for (const name of cases)
            for (const t of results[name]!.timings) yield t;
        })(),
      ];
      if (all.length === 0) return { datasets: [] };

      const min = Math.min(...all);
      const max = Math.max(...all);
      const binWidth = Math.max(BIN, (max - min) / MAX_BINS);
      const start = Math.floor(min / binWidth) * binWidth;
      const binCount = Math.floor((max - start) / binWidth) + 1;

      return {
        datasets: cases.map((name, i) => {
          const timings = results[name]!.timings;
          const total = timings.length || 1;
          const counts = Array.from({ length: binCount }, () => 0);
          for (const t of timings) {
            counts[Math.floor((t - start) / binWidth)]!++;
          }
          return {
            label: name,
            data: counts.map((c, k) => ({
              x: start + (k + 0.5) * binWidth,
              y: (c / total) * 100,
            })),
            borderColor: color(i),
            borderWidth: 2,
            pointRadius: 0,
            pointHitRadius: 8,
            stepped: 'middle' as const,
          };
        }),
      };
    },
  },
  ['Loaded Size']: {
    config: {
      type: 'bar',
      options: {
        scales: {
          x: { stacked: true },
          y: { stacked: true, title: { display: true, text: 'Size (KB)' } },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) =>
                `${item.dataset.label}\n${(item.parsed.y || 0).toFixed(2)}KB`,
            },
          },
        },
      },
      plugins: [
        {
          id: 'total-label',
          afterDatasetsDraw(chart) {
            const ctx = chart.ctx;
            const meta = chart.getDatasetMeta(chart.data.datasets.length - 1);
            if (!meta?.data?.length) return;

            // Draw total labels on top of bars
            ctx.font = '12px Arial';
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';

            meta.data.map((bar, index) => {
              const total = chart.data.datasets.reduce(
                (acc, dataset) => acc + (dataset.data[index] as number),
                0,
              );
              ctx.fillText(`${total.toFixed(2)} KB`, bar.x, bar.y - 5);
            });
          },
        },
      ],
    },
    data(results) {
      const cases = Object.keys(results);
      if (cases.length === 0) return { labels: [], datasets: [] };

      const globalDeps = new Set<string>();
      const caseDeps: Record<string, Record<string, number>> = {};
      for (const caseName of cases) {
        caseDeps[caseName] = {};
        for (const [depName, size] of Object.entries(results[caseName]!.deps)) {
          globalDeps.add(depName);
          caseDeps[caseName][depName] ??= size / 1e3;
        }
      }

      return {
        labels: cases,
        datasets: [...globalDeps].map((depName, i) => ({
          label: depName,
          data: cases.map((name) => caseDeps[name]![depName]! ?? 0),
          backgroundColor: color(i),
        })),
      };
    },
  },
};
export const Charts = (results: BenchmarkResultMap) =>
  Object.keys(CHART_CONFIGS).map((title) => {
    const container = canvas({
      style: 'width:100%; cursor:zoom-in;',
      ondblclick: () => chart?.resetZoom(),
    });
    const { config, data } = CHART_CONFIGS[title]!;
    let chart: Chart | null = null;

    van.derive(() => {
      if (!chart) {
        // initial render
        const cfg = { ...config, data: data(results) };
        cfg.options!.aspectRatio = innerWidth / (innerHeight / 2);
        if (cfg.options!.scales) {
          Object.keys(cfg.options!.scales).forEach((scaleKey) => {
            const scale = cfg.options!.scales![scaleKey];
            if (scale) {
              (scale.grid ??= {}).color = '#333';
              (scale.ticks ??= {}).color = '#fff';
            }
          });
        }
        chart = new Chart(container, cfg);
      } else {
        // update existing
        chart.data = data(results);
        chart.update();
      }
    });

    return [h3(title), container];
  });
