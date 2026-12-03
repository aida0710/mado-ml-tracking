import { DISTRIBUTION_GROUP_ALL, type DistributionQueryResult } from '@mmt/contracts';
import type { DistributionChartSource } from './distributionBars';
import { groupSeriesId } from './metricSeries';

/**
 * queryの結果を図の対象にする。対象ごと（combine none）なら要求の順のRun・DatasetVersion、
 * まとめたもの（sum/mean）ならグループ。グループはメトリクスのグループの線と同じidにし、同じ
 * グループは同じ色にする。全体で1つのグループ（groupByなし）は`allGroupLabel`で呼び、ほかの
 * グループは`groupLabel`で合計か平均かを添える（凡例と読み上げの要約がその名前を使う）。
 */
export function distributionQuerySources(
  queryResult: DistributionQueryResult,
  labels: {
    sourceLabel: (sourceId: string) => string;
    allGroupLabel: string;
    groupLabel: (label: string) => string;
  },
): DistributionChartSource[] {
  if (queryResult.groups.length)
    return queryResult.groups.map((group) => ({
      id: groupSeriesId(group.groupKey),
      label: group.groupKey === DISTRIBUTION_GROUP_ALL ? labels.allGroupLabel : labels.groupLabel(group.label),
      combined: true,
      content: group.content,
    }));
  return queryResult.sources.map((source) => ({
    id: source.sourceId,
    label: labels.sourceLabel(source.sourceId),
    combined: false,
    content: source.content,
  }));
}
