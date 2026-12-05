import type { ArtifactTree, LatestMetricValue, TrainingDataStagePage } from '@mmt/contracts';
import { isSystemMetricKey } from './systemMetricKeys';
import { trainingDataTimeline } from './trainingDataTimeline';

/**
 * MetricsとSystem metricsのタブに並ぶ図の数。Metricsのタブには分布の図も並ぶので、分布のkeyの数が
 * 届くまで（undefined）はMetricsの数を決めない。
 */
export function metricTabCounts(
  latestMetrics: Record<string, LatestMetricValue>,
  distributionKeyCount: number | undefined,
): { metrics: number | undefined; systemMetrics: number } {
  const keys = Object.keys(latestMetrics);
  const systemMetrics = keys.filter(isSystemMetricKey).length;
  return {
    metrics: distributionKeyCount === undefined ? undefined : keys.length - systemMetrics + distributionKeyCount,
    systemMetrics,
  };
}

/**
 * Runの最新のArtifactの数。ルートの直下のファイルと、各ディレクトリの下の全階層のファイルを足す。
 * ディレクトリが応答に入りきらなかったときは数えきれないのでundefined。
 */
export function artifactFileCount(tree: ArtifactTree): number | undefined {
  if (tree.directoriesTruncated) return undefined;
  return tree.directories.reduce((total, directory) => total + directory.fileCount, tree.fileCount);
}

/** 学習データの履歴の表の行数。開始時の構成が空で変更も無ければ0で、タブは空になる。 */
export function trainingDataConfigurationCount(page: TrainingDataStagePage): number {
  return trainingDataTimeline(page).length;
}
