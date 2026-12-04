import { runsByIds } from '../api/runsByIds';
import { runIdsInVersionNames, runNamesOf, type RunNames } from '../lib/datasetVersionLabel';
import { useQuery } from './useQuery';

const NO_RUN_NAMES: RunNames = new Map();

/**
 * `run-<Run id>`と名付けたバージョン名に入っているRunの名前。画面でそのRunの名前で呼ぶのに使う。
 * 読み終わるまでと、読めなかったRunは表に無い（idを縮めて出す）。
 */
export function useDatasetVersionRunNames(projectId: string, versionNames: readonly string[]): RunNames {
  const runIds = runIdsInVersionNames(versionNames).sort();
  const runs = useQuery({
    key: runIds.length ? `${projectId}:dataset-version-runs:${runIds.join(',')}` : null,
    load: async (signal) => runNamesOf(await runsByIds(projectId, runIds, signal)),
  });
  return runs.value ?? NO_RUN_NAMES;
}
