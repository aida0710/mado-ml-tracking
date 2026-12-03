import { MAX_SERIES_GROUPS, type RunGroupBy } from '@mmt/contracts';
import type { Connection } from '../db/database.js';
import { DomainError, notFound } from '../domain/errors.js';
import { groupRuns, type RunGroupAssignment } from '../domain/metricSeries/runGrouping.js';
import { readRunGroupValues } from '../repositories/metricSeriesRepository.js';

/**
 * RunをtagかparameterかExperimentの値でグループに分ける（メトリクスのグループと分布の合計・平均が
 * 共有する規則）。別のProjectのRunは、存在が漏れないよう無いRunと同じ404にする。グループが
 * MAX_SERIES_GROUPSを超えたら422 too_many_groups。
 */
export async function assignRunGroups(
  connection: Connection,
  request: { projectId: string; runIds: readonly string[]; groupBy: RunGroupBy },
): Promise<RunGroupAssignment[]> {
  const values = await readRunGroupValues(connection, {
    projectId: request.projectId,
    runIds: [...request.runIds],
    groupBy: request.groupBy,
  });
  if (values.length !== request.runIds.length) notFound('run');
  const valuesByRun = new Map(values.map((value) => [value.runId, value]));
  const assignments = groupRuns(request.runIds.map((runId) => valuesByRun.get(runId)!));
  if (assignments.length > MAX_SERIES_GROUPS)
    throw new DomainError({
      status: 422,
      code: 'too_many_groups',
      message: `more than ${MAX_SERIES_GROUPS} groups`,
      details: { limit: MAX_SERIES_GROUPS },
    });
  return assignments;
}
