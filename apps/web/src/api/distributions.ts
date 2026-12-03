import { z } from 'zod';
import { jsonRequestInit, requestJson } from '@mado/design-system/http';
import type { DistributionQueryRequest, DistributionSourceSelection } from '@mmt/contracts';
import {
  distributionHistorySchema,
  distributionKeyListSchema,
  distributionListSchema,
  distributionQueryResultSchema,
} from '@mmt/contracts/schemas';
import { encodeId, projectPath } from './http';

/** 分布を記録したDatasetVersion。 */
export interface DatasetVersionReference {
  datasetId: string;
  versionId: string;
}

const datasetVersionDistributionsPath = (projectId: string, version: DatasetVersionReference) =>
  `${projectPath(projectId)}/datasets/${encodeId(version.datasetId)}/versions/${encodeId(version.versionId)}/distributions`;

/** 分布（Distribution）の読み取りと、DatasetVersionの分布の削除。記録はSDKと別の道具が行う。 */
export const distributionsApi = {
  /** 対象（Run・検索・DatasetVersion）が記録したkey。key順で、同じkeyで種類が違えば種類ごとに1行。 */
  keys: (projectId: string, selection: DistributionSourceSelection, signal?: AbortSignal) =>
    requestJson(`${projectPath(projectId)}/distributions/keys`, {
      schema: distributionKeyListSchema,
      init: jsonRequestInit('POST', selection, { signal }),
    }),
  /** 対象ごと（combine none）か、まとめた（sum/mean）1つのkeyの分布。 */
  query: (projectId: string, body: DistributionQueryRequest, signal?: AbortSignal) =>
    requestJson(`${projectPath(projectId)}/distributions/query`, {
      schema: distributionQueryResultSchema,
      init: jsonRequestInit('POST', body, { signal }),
    }),
  /** 1つのRunの1つのkeyの記録をstep順に。stepが`maxSteps`を超えると等間隔に選ぶ。 */
  history: (
    projectId: string,
    request: { runId: string; key: string; maxSteps?: number },
    signal?: AbortSignal,
  ) => {
    const search = new URLSearchParams({ key: request.key });
    if (request.maxSteps !== undefined) search.set('maxSteps', String(request.maxSteps));
    return requestJson(
      `${projectPath(projectId)}/runs/${encodeId(request.runId)}/distributions/history?${search}`,
      { schema: distributionHistorySchema, init: { signal } },
    );
  },
  /** DatasetVersionに付けた分布（key順）。 */
  datasetVersionDistributions: async (
    projectId: string,
    version: DatasetVersionReference,
    signal?: AbortSignal,
  ) =>
    (
      await requestJson(datasetVersionDistributionsPath(projectId, version), {
        schema: distributionListSchema,
        init: { signal },
      })
    ).items,
  /** 計算の誤りを直すために、DatasetVersionの分布を1つ消す。Runの分布は消せない。 */
  deleteDatasetVersionDistribution: (
    projectId: string,
    version: DatasetVersionReference,
    distributionId: string,
  ) =>
    requestJson(`${datasetVersionDistributionsPath(projectId, version)}/${encodeId(distributionId)}`, {
      schema: z.undefined(),
      init: { method: 'DELETE' },
    }),
};
