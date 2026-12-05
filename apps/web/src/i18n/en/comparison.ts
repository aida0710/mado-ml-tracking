import { formatEnglishCount } from '../formatEnglishCount';

export const comparisonText = {
  comparisonBaselineRun: 'Baseline run',
  comparisonNoBaseline: 'None',
  comparisonBaselineMarker: 'Baseline',
  comparisonOnlyDifferences: 'Only differences',
  comparisonDownloadCsv: 'Download CSV',
  comparisonModelVersion: 'Model version',
  comparisonDatasetVersions: 'Evaluation dataset version',
  comparisonNoDifferences: 'No differences between the selected runs',
  comparisonFilters: 'Comparison table display',
  comparisonInternalTags: 'Internal tags',
  comparisonCharts: 'Metric charts',
  comparisonAddRuns: 'Add runs',
  comparisonAddRunsTitle: 'Add runs to compare',
  comparisonAddRunsFromExperiments: 'Choose from runs in the same experiments as the compared runs.',
  comparisonAddRunsFromProject: 'Choose from the runs in this project.',
  comparisonRunNameFilter: 'Filter by run name',
  comparisonNoRunCandidates: 'No runs to add. Change the name filter, or record other runs in Experiments.',
  comparisonAddSelectedRuns: 'Add',
  exportRunsCsv: 'Export search results to CSV',
  exportingRunsCsv: 'Creating CSV…',
  exportRunsTruncated:
    'Matching runs exceeded the export limit. The export was truncated, as noted at the end of the CSV.',
} as const;

// 値を埋め込む文言。catalogのtextTemplatesにまとめる。
export const comparisonTextTemplates = {
  comparisonRunCountOutOfRange: (minimum: number, maximum: number) =>
    `Select ${minimum}–${maximum} runs to compare.`,
  comparisonRowGroupToggle: (label: string, rowCount: number) => `${label} (${formatEnglishCount(rowCount, 'row')})`,
  comparisonRemoveRun: (runName: string) => `Remove ${runName} from the comparison`,
  comparisonMinimumRuns: (minimum: number) => `A comparison needs at least ${formatEnglishCount(minimum, 'run')}.`,
  comparisonRunLimit: (remaining: number, maximum: number) =>
    remaining > 0
      ? `You can add ${formatEnglishCount(remaining, 'more run')} (up to ${maximum}).`
      : `You can compare up to ${formatEnglishCount(maximum, 'run')}.`,
};
