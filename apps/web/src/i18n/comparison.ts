import * as english from './en/comparison';
import { localized } from './localized';
// Runの比較の画面とCSVの書き出し。項目はrun-comparison-csv-exportが受け持つ。
export const comparisonText = localized({
  comparisonBaselineRun: '基準Run',
  comparisonNoBaseline: 'なし',
  comparisonBaselineMarker: '基準',
  comparisonOnlyDifferences: '差のある行だけ',
  comparisonDownloadCsv: 'CSVをダウンロード',
  comparisonModelVersion: 'モデルバージョン',
  comparisonDatasetVersions: '評価データセットバージョン',
  comparisonNoDifferences: '選んだRunの間に差のある行はありません',
  comparisonFilters: '比較表の表示',
  comparisonInternalTags: '内部のタグ',
  comparisonCharts: 'メトリクスの図',
  comparisonAddRuns: 'Runを追加',
  comparisonAddRunsTitle: '比較するRunを追加',
  comparisonAddRunsFromExperiments: '比べているRunと同じ実験のRunから選びます。',
  comparisonAddRunsFromProject: 'プロジェクトのRunから選びます。',
  comparisonRunNameFilter: 'Run名で絞り込む',
  comparisonNoRunCandidates: '追加できるRunがありません。名前の絞り込みを変えるか、Experimentsで別のRunを記録してください。',
  comparisonAddSelectedRuns: '追加',
  exportRunsCsv: '検索結果をCSV出力',
  exportingRunsCsv: 'CSVを作成しています…',
  exportRunsTruncated:
    '一致したRunが出力の上限を超えたため、途中で打ち切りました。CSVの末尾にも記載しています。',
} as const, english.comparisonText);

// 値を埋め込む文言。catalogのtextTemplatesにまとめる。
export const comparisonTextTemplates = localized({
  comparisonRunCountOutOfRange: (minimum: number, maximum: number) =>
    `比較するRunを${minimum}〜${maximum}件選んでください。`,
  /** 畳んだまとまりを開くボタン。まとまりの名前と、その中の行の数。 */
  comparisonRowGroupToggle: (label: string, rowCount: number) => `${label}（${rowCount}行）`,
  comparisonRemoveRun: (runName: string) => `${runName}を比較から外す`,
  comparisonMinimumRuns: (minimum: number) => `比較には${minimum}件以上のRunが要ります。`,
  comparisonRunLimit: (remaining: number, maximum: number) =>
    remaining > 0 ? `あと${remaining}件まで追加できます（最大${maximum}件）。` : `比較できるRunは${maximum}件までです。`,
}, english.comparisonTextTemplates);
