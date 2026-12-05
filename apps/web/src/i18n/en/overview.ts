// Projectの概要の画面。動いているRun、最近の失敗、最近のモデルバージョンとレポートを並べる。
export const overviewText = {
  overview: 'Overview',
  overviewRunningRuns: 'Running runs',
  overviewRunningRunsEmpty: 'No runs are running',
  overviewRunningRunsOpen: 'See all running runs',
  overviewFailedRunsEmpty: 'No runs failed in this period',
  overviewFailedRunsOpen: 'See all failed runs',
  overviewModelVersions: 'Recently registered model versions',
  overviewModelVersionsEmpty: 'No model versions registered yet',
  overviewModelVersionsOpen: 'Open Models',
  overviewReports: 'Recently updated reports',
  overviewReportsOpen: 'Open Reports',
  overviewRun: 'Run',
  overviewExperiment: 'Experiment',
  overviewStartedAt: 'Started',
  overviewEndedAt: 'Ended',
  overviewError: 'Error',
  overviewModelVersion: 'Model / version',
  overviewRegisteredAt: 'Registered',
  overviewNoExperiments: 'No experiments yet. Create the first experiment in Experiments to start recording runs.',
  overviewNoExperimentsForViewer: 'No experiments yet.',
  overviewOpenExperiments: 'Open Experiments',
};

// 値を埋め込む文言。catalogのtextTemplatesにまとめる。
export const overviewTextTemplates = {
  overviewDescription: (count: number) => `Each list shows up to ${count} items, newest first.`,
  overviewFailedRuns: (hours: number) => `Runs that failed in the last ${hours} hours`,
};
