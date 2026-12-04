import { useId, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { DatasetVersion, Distribution, DistributionCombine } from '@mmt/contracts';
import { DatasetVersionComparePicker } from './DatasetVersionComparePicker';
import { DistributionCard } from './DistributionCard';
import { DISTRIBUTION_CARD_CHART_HEIGHT_PX, DISTRIBUTION_CARD_SETTINGS } from './distributionCardSettings';
import { SourceRunDistributions } from './SourceRunDistributions';
import { DistributionChart } from '../charts/DistributionChart';
import { DistributionResultView } from '../charts/DistributionResultView';
import { ConfirmDialog } from '../ConfirmDialog';
import { ErrorNotice, Loading, Resource } from '../Feedback';
import { distributionsApi } from '../../api/distributions';
import type { DistributionPlanData } from '../../api/distributionPlans';
import { useDatasetVersionDistributions } from '../../hooks/useDatasetVersionDistributions';
import { useDistributionPanelData } from '../../hooks/useDistributionPanelData';
import {
  datasetDistributionCombine,
  isSummable,
  planDatasetComparison,
} from '../../lib/datasetDistributionRequests';
import { displayDatasetVersionName, type RunNames } from '../../lib/datasetVersionLabel';
import type { DistributionValueMode } from '../../lib/distributionBars';
import { formatErrorMessage } from '../../lib/errorMessage';
import { distributionsText, distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

/**
 * データセットのバージョンの分布。keyごとに1つの棒グラフで、同じデータセットのほかのバージョンと
 * 並べたり合計したりできる。分布が無く作成元のRunがあれば、そのRunの最新の分布を出す。
 */
export function DatasetVersionDistributions({
  version,
  versions,
  runNames,
  canEdit,
}: {
  version: DatasetVersion;
  /** 同じデータセットのバージョン（比べる候補とバージョンの名前）。 */
  versions: readonly DatasetVersion[];
  /** `run-<Run id>`と名付けたバージョンを呼ぶRunの名前。 */
  runNames: RunNames;
  canEdit: boolean;
}) {
  useLocale();
  const headingId = useId();
  const list = useDatasetVersionDistributions(version);
  return (
    <section className="dataset-distributions" aria-labelledby={headingId} data-testid="dataset-distributions">
      <div className="section-heading">
        <h3 id={headingId}>{distributionsText.datasetSection}</h3>
      </div>
      <Resource query={list}>
        {(distributions) =>
          distributions.length ? (
            <DatasetDistributionCharts
              version={version}
              versions={versions}
              runNames={runNames}
              distributions={distributions}
              canEdit={canEdit}
              onDeleted={list.reload}
            />
          ) : version.sourceRunId ? (
            <SourceRunDistributions projectId={version.projectId} runId={version.sourceRunId} />
          ) : (
            <p className="muted">{distributionsText.datasetNone}</p>
          )
        }
      </Resource>
    </section>
  );
}

function DatasetDistributionCharts({
  version,
  versions,
  runNames,
  distributions,
  canEdit,
  onDeleted,
}: {
  version: DatasetVersion;
  versions: readonly DatasetVersion[];
  runNames: RunNames;
  distributions: readonly Distribution[];
  canEdit: boolean;
  onDeleted: () => void;
}) {
  useLocale();
  const [compareVersionIds, setCompareVersionIds] = useState<string[]>([]);
  const [isSummed, setSummed] = useState(false);
  const [valueMode, setValueMode] = useState<DistributionValueMode>('value');
  const [toDelete, setToDelete] = useState<Distribution | null>(null);
  const comparison = useDistributionPanelData({
    projectId: version.projectId,
    plans: planDatasetComparison({ distributions, versionId: version.id, compareVersionIds, isSummed }),
    live: false,
  });
  const versionLabels = Object.fromEntries(
    versions.map((item) => [item.id, displayDatasetVersionName(item.version, runNames)]),
  );
  const isComparing = compareVersionIds.length > 0;
  return (
    <>
      <div className="dataset-distributions-controls">
        <DatasetVersionComparePicker
          candidates={versions.filter((item) => item.id !== version.id)}
          runNames={runNames}
          selectedIds={compareVersionIds}
          onChange={setCompareVersionIds}
        />
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={isSummed && isComparing}
            disabled={!isComparing}
            onChange={(event) => setSummed(event.target.checked)}
          />
          {distributionsText.combineSum}
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={valueMode === 'share'}
            onChange={(event) => setValueMode(event.target.checked ? 'share' : 'value')}
          />
          {distributionsText.valueModeShare}
        </label>
      </div>
      <ErrorNotice message={comparison.error} retry={comparison.reload} />
      <div className="distribution-cards">
        {distributions.map((distribution) => (
          <DistributionCard
            key={distribution.id}
            title={distribution.key}
            actions={
              canEdit && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`${distributionsText.deleteDistribution}: ${distribution.key}`}
                  title={distributionsText.deleteDistribution}
                  onClick={() => setToDelete(distribution)}
                >
                  <Trash2 size={15} />
                </button>
              )
            }
          >
            {isComparing ? (
              <ComparedDistribution
                planData={comparison.value?.[distribution.key]}
                combine={datasetDistributionCombine(distribution, isSummed)}
                valueMode={valueMode}
                versionLabels={versionLabels}
                styleIds={[version.id, ...compareVersionIds]}
                onRetry={comparison.reload}
              />
            ) : (
              <DistributionChart
                sources={[{ id: version.id, label: displayDatasetVersionName(version.version, runNames), combined: false, content: distribution }]}
                unit={distribution.unit}
                sort={DISTRIBUTION_CARD_SETTINGS.sort}
                maxCategories={DISTRIBUTION_CARD_SETTINGS.maxCategories}
                valueMode={valueMode}
                height={DISTRIBUTION_CARD_CHART_HEIGHT_PX}
              />
            )}
            {isSummed && isComparing && !isSummable(distribution) && (
              <p className="muted distribution-card-note">{distributionsText.datasetScoreNotSummed}</p>
            )}
          </DistributionCard>
        ))}
      </div>
      {toDelete && (
        <ConfirmDialog
          title={distributionsText.deleteDistribution}
          message={distributionsTextTemplates.deleteConfirm(toDelete.key)}
          confirmLabel={distributionsText.delete}
          destructive
          onConfirm={() =>
            distributionsApi.deleteDatasetVersionDistribution(
              version.projectId,
              { datasetId: version.datasetId, versionId: version.id },
              toDelete.id,
            )
          }
          onConfirmed={() => {
            setToDelete(null);
            onDeleted();
          }}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );
}

/** ほかのバージョンと並べた（または合計した）1つのkeyの図。 */
function ComparedDistribution({
  planData,
  combine,
  valueMode,
  versionLabels,
  styleIds,
  onRetry,
}: {
  planData: DistributionPlanData | undefined;
  combine: DistributionCombine;
  valueMode: DistributionValueMode;
  versionLabels: Readonly<Record<string, string>>;
  styleIds: readonly string[];
  onRetry: () => void;
}) {
  if (!planData) return <Loading />;
  if (planData.kind === 'failed')
    return <ErrorNotice message={formatErrorMessage(planData.failure)} retry={onRetry} />;
  return (
    <DistributionResultView
      config={{ ...DISTRIBUTION_CARD_SETTINGS, combine, valueMode }}
      distribution={planData}
      sourceLabels={versionLabels}
      styleIds={styleIds}
      height={DISTRIBUTION_CARD_CHART_HEIGHT_PX}
    />
  );
}
