import { useMemo } from 'react';
import { DistributionCard } from './DistributionCard';
import { DISTRIBUTION_CARD_CHART_HEIGHT_PX, DISTRIBUTION_CARD_SETTINGS } from './distributionCardSettings';
import { DistributionResultView } from '../charts/DistributionResultView';
import { ErrorNotice, Loading, Resource } from '../Feedback';
import { useDistributionKeys } from '../../hooks/useDistributionKeys';
import { useDistributionPanelData } from '../../hooks/useDistributionPanelData';
import { useRun } from '../../hooks/useRun';
import { planLatestRunDistributions } from '../../lib/datasetDistributionRequests';
import { distributionKeyNames } from '../../lib/distributionKeys';
import { formatErrorMessage } from '../../lib/errorMessage';
import { shortRunId } from '../../lib/format';
import { distributionsText } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

/**
 * 分布の無いバージョンの作成元のRunの、keyごとの最新の分布。前処理のRunが記録した分布を、
 * バージョンにもう一度付けなくても見られるようにする。
 */
export function SourceRunDistributions({ projectId, runId }: { projectId: string; runId: string }) {
  useLocale();
  const selection = useMemo(() => ({ runIds: [runId] }), [runId]);
  const keys = useDistributionKeys(projectId, selection);
  const keyNames = useMemo(() => distributionKeyNames(keys.value ?? []), [keys.value]);
  const latestDistributions = useDistributionPanelData({
    projectId,
    plans: planLatestRunDistributions(runId, keyNames),
    live: false,
  });
  // 名前が届くまでは、生成元Runのリンクと同じく短いIDで出す。
  const run = useRun(projectId, runId);
  const runLabels = { [runId]: run.value?.name ?? shortRunId(runId) };
  return (
    <div className="source-run-distributions" data-testid="source-run-distributions">
      <h4>{distributionsText.sourceRunDistributions}</h4>
      <Resource query={keys}>
        {() =>
          keyNames.length ? (
            <>
              <p className="muted">{distributionsText.sourceRunDistributionsHint}</p>
              <ErrorNotice message={latestDistributions.error} retry={latestDistributions.reload} />
              <div className="distribution-cards">
                {keyNames.map((key) => {
                  const planData = latestDistributions.value?.[key];
                  return (
                    <DistributionCard key={key} title={key}>
                      {!planData ? (
                        <Loading />
                      ) : planData.kind === 'failed' ? (
                        <ErrorNotice
                          message={formatErrorMessage(planData.failure)}
                          retry={latestDistributions.reload}
                        />
                      ) : (
                        <DistributionResultView
                          config={{ ...DISTRIBUTION_CARD_SETTINGS, combine: 'none', valueMode: 'value' }}
                          distribution={planData}
                          sourceLabels={runLabels}
                          height={DISTRIBUTION_CARD_CHART_HEIGHT_PX}
                        />
                      )}
                    </DistributionCard>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="muted">{distributionsText.sourceRunNone}</p>
          )
        }
      </Resource>
    </div>
  );
}
