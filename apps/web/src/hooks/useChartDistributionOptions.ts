import { useMemo, useState } from 'react';
import type { DistributionCombine, DistributionKeySummary, DistributionSourceSelection } from '@mmt/contracts';
import type { ChartDistributionOptions } from '../components/charts/chartProps';
import { distributionKeyNames } from '../lib/distributionKeys';
import { useDistributionKeys } from './useDistributionKeys';

// 対象が無ければ記録も無い。
const NO_KEY_SUMMARIES: readonly DistributionKeySummary[] = [];

/**
 * 図のグリッドに渡す分布の選択肢と、既定の配置に使うkeyの名前。Runが1つなら推移を描け、
 * 複数なら対象をまとめられる。`isLoading`は最初のkeyの一覧が届くまでだけ真で、ページはその間
 * 既定の配置を作らない（後からパネルが増えて並びが動かないように）。対象が変わったときと
 * ポーリングが失敗したときは、新しい一覧が届くまで前の一覧を使う。読み込み中の表示に替えると
 * グリッドとそのツールバーが作り直され、操作中の入力からフォーカスが外れるため。最初の一覧の
 * 失敗はページでは図の失敗にせず分布の無いページとして出し、パネルの編集画面（`keys.error`）に出す。
 */
export function useChartDistributionOptions({
  projectId,
  selection,
  defaultCombine,
  live = false,
}: {
  projectId: string;
  selection: DistributionSourceSelection | null;
  defaultCombine: DistributionCombine;
  live?: boolean;
}): { distributions: ChartDistributionOptions; distributionKeys: string[]; isLoading: boolean } {
  const keys = useDistributionKeys(projectId, selection, { live });
  const [lastKeySummaries, setLastKeySummaries] = useState<DistributionKeySummary[] | undefined>();
  if (keys.value !== undefined && keys.value !== lastKeySummaries) setLastKeySummaries(keys.value);
  const keySummaries = selection === null ? NO_KEY_SUMMARIES : (keys.value ?? lastKeySummaries);
  const keysError = keySummaries === undefined ? keys.error : null;
  const isLoading = keySummaries === undefined && keysError === null;
  const isSingleRun = selection?.runIds?.length === 1;
  const distributions = useMemo(
    (): ChartDistributionOptions => ({
      keys: { value: keySummaries, loading: isLoading, error: keysError, reload: keys.reload },
      canCombine: !isSingleRun,
      canShowTrend: isSingleRun,
      defaultCombine,
    }),
    [keySummaries, isLoading, keysError, keys.reload, isSingleRun, defaultCombine],
  );
  const distributionKeys = useMemo(() => distributionKeyNames(keySummaries ?? []), [keySummaries]);
  return { distributions, distributionKeys, isLoading };
}
