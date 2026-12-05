import * as english from './en/charts';
import { localized } from './localized';
// メトリクスの図と、その操作・凡例・ツールチップ。項目はmetrics-chart-core-webが受け持つ。
export const chartsText = localized({
  chartNoData: '表示できる値がありません',
  chartSmoothing: '平滑化',
  chartSmoothingNone: 'なし',
  chartSmoothingEma: 'EMA（指数移動平均）',
  chartSmoothingGaussian: 'ガウス',
  chartSmoothingRunningAverage: '移動平均',
  chartSmoothingWeight: '平滑化の強さ',
  chartXAxis: 'x軸',
  chartXAxisStep: 'Step',
  chartXAxisRelativeTime: '経過時間',
  chartXAxisWallTime: '時刻',
  chartXAxisMetric: 'メトリクス',
  chartXAxisMetricKey: 'x軸のメトリクス',
  chartLogX: 'x軸を対数',
  chartLogY: 'y軸を対数',
  chartShowRange: '範囲（最小〜最大）を表示',
  chartShowRaw: '平滑化前の線を表示',
  chartLegend: '凡例',
  chartShowAllSeries: 'すべて表示',
  chartLegendFold: '凡例をたたむ',
  chartResetZoom: 'ズームを戻す',
  chartZoomHint: 'ドラッグした範囲を拡大します',
  chartKeyboardHint: '←→ で値を表示、+ と - で拡大と縮小、Esc で値を隠す',
  chartKeyboardRoleDescription: '図',
  chartResumeMarker: '再開',
  chartGroupSuffix: '（平均）',
} as const, english.chartsText);

// 値を埋め込む文言。catalogのtextTemplatesにまとめる。
export const chartsTextTemplates = localized({
  chartLogExcluded: (count: number) =>
    `対数軸に置けない0以下の値 ${count} 点を描いていません。`,
  chartTooltipMore: (count: number) => `ほか ${count} 件`,
  chartLegendShowFolded: (count: number) => `ほか ${count} 件を表示`,
  chartAriaLabel: (seriesCount: number) => `メトリクスの図（${seriesCount} 系列）`,
  chartLineSummary: (line: { label: string; latest: string; latestAt: string; min: string; max: string }) =>
    `${line.label}: 最新 ${line.latest}（${line.latestAt}）、最小 ${line.min}、最大 ${line.max}。`,
  chartLineSummaryMore: (count: number) => `ほか ${count} 系列。`,
  chartResumeMarkerOf: (runLabel: string) => `${runLabel} を再開`,
}, english.chartsTextTemplates);
