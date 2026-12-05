import { formatEnglishCount } from '../formatEnglishCount';
export const chartsText = {
  chartNoData: 'No values to display',
  chartSmoothing: 'Smoothing',
  chartSmoothingNone: 'None',
  chartSmoothingEma: 'EMA (exponential moving average)',
  chartSmoothingGaussian: 'Gaussian',
  chartSmoothingRunningAverage: 'Moving average',
  chartSmoothingWeight: 'Smoothing strength',
  chartXAxis: 'X axis',
  chartXAxisStep: 'Step',
  chartXAxisRelativeTime: 'Elapsed time',
  chartXAxisWallTime: 'Time',
  chartXAxisMetric: 'Metrics',
  chartXAxisMetricKey: 'X-axis metric',
  chartLogX: 'Logarithmic X axis',
  chartLogY: 'Logarithmic Y axis',
  chartShowRange: 'Show range (min–max)',
  chartShowRaw: 'Show unsmoothed lines',
  chartLegend: 'Legend',
  chartShowAllSeries: 'Show all',
  chartLegendFold: 'Fold legend',
  chartResetZoom: 'Reset zoom',
  chartZoomHint: 'Drag to zoom into a range',
  chartKeyboardHint: '← → to show values, + and - to zoom in and out, Esc to hide values',
  chartKeyboardRoleDescription: 'chart',
  chartResumeMarker: 'Resume',
  chartGroupSuffix: '(average)',
} as const;

// 値を埋め込む文言。catalogのtextTemplatesにまとめる。
export const chartsTextTemplates = {
  chartLogExcluded: (count: number) =>
    `${formatEnglishCount(count, 'non-positive point')} ${count === 1 ? 'is' : 'are'} omitted from the logarithmic axis.`,
  chartTooltipMore: (count: number) => `${count} more`,
  chartLegendShowFolded: (count: number) => `Show ${count} more`,
  chartAriaLabel: (seriesCount: number) => `Metric chart (${seriesCount} series)`,
  chartLineSummary: (line: { label: string; latest: string; latestAt: string; min: string; max: string }) =>
    `${line.label}: latest ${line.latest} (${line.latestAt}), min ${line.min}, max ${line.max}.`,
  chartLineSummaryMore: (count: number) => `${count} more series.`,
  chartResumeMarkerOf: (runLabel: string) => `Resume ${runLabel}`,
};
