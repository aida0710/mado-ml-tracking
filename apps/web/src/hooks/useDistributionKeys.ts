import type { DistributionSourceSelection } from '@mmt/contracts';
import { distributionsApi } from '../api/distributions';
import { EXECUTION_POLL_MS, useQuery } from './useQuery';

/**
 * 対象が記録した分布のkey（key順、同じkeyで種類が違えば種類ごとに1行）。対象が無ければnullを渡す。
 * 実行中のRunは記録を続けるので、その間は新しいkeyを拾うためにポーリングする。
 */
export function useDistributionKeys(
  projectId: string,
  selection: DistributionSourceSelection | null,
  options: { live?: boolean } = {},
) {
  return useQuery({
    key: selection ? JSON.stringify(['distribution-keys', projectId, selection]) : null,
    load: async (signal) => (await distributionsApi.keys(projectId, selection!, signal)).items,
    pollMs: options.live ? EXECUTION_POLL_MS : undefined,
  });
}
