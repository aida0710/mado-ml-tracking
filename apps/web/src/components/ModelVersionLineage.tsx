import { Link } from 'react-router-dom';
import type { AutomatedRunSummary, DatasetVersion, ModelVersionDetail, Run } from '@mmt/contracts';
import { LineageGraph } from './LineageGraph';
import { useDatasetVersionRunNames } from '../hooks/useDatasetVersionRunNames';
import { storedQualifiedDatasetVersionName } from '../lib/datasetVersionLabel';
import { datasetVersionNodeLabels, withRunNamedVersionLabels } from '../lib/lineageRunNamedVersions';
import { buildModelVersionLineage, LINEAGE_RESULT_RUN_LIMIT } from '../lib/modelVersionLineage';
import { lineageFocusPath } from '../lib/lineageFocus';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { lineageText } from '../i18n/lineage';

/** バージョンの来歴の帯。学習に使ったデータセット → 学習Run → バージョン → 推論・評価のRun。 */
export function ModelVersionLineage({
  projectId,
  detail,
  sourceRun,
  trainingDatasets,
  resultRuns,
}: {
  projectId: string;
  detail: ModelVersionDetail;
  sourceRun: Run | undefined;
  trainingDatasets: DatasetVersion[];
  resultRuns: AutomatedRunSummary[];
}) {
  useLocale();
  const { model, version } = detail;
  const storedLineage = buildModelVersionLineage({
    model,
    version,
    sourceRun: sourceRun ?? null,
    datasetLabels: new Map(
      trainingDatasets.map((dataset) => [dataset.id, storedQualifiedDatasetVersionName(dataset)]),
    ),
    datasetParents: new Map(
      trainingDatasets.map((dataset) => [dataset.id, dataset.parentDatasetVersionIds]),
    ),
    resultRuns,
  });
  // 学習に使った推論の出力（`run-<Run id>`のバージョン）を作ったRunは帯に無いので、帯に出る
  // バージョンの分だけ名前を読む。
  const runNames = useDatasetVersionRunNames(projectId, datasetVersionNodeLabels(storedLineage));
  const lineage = withRunNamedVersionLabels(storedLineage, runNames);
  return (
    <section className="model-version-section" aria-label={text.modelVersionLineage}>
      <div className="section-heading">
        <h2>{text.modelVersionLineage}</h2>
        <Link className="button small" to={lineageFocusPath(projectId, version.id)}>
          {lineageText.lineageOpenModel}
        </Link>
      </div>
      <div className="model-version-lineage">
        <LineageGraph key={`${projectId}:${version.id}`} graph={lineage} projectId={projectId} />
      </div>
      {resultRuns.length > LINEAGE_RESULT_RUN_LIMIT && (
        <p className="muted">{text.modelVersionLineageTruncated}</p>
      )}
    </section>
  );
}
