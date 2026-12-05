import { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Run, RunGroupBy, RunSearchRequest } from '@mmt/contracts';
import { ChartPanelGrid, type ChartLayoutChange } from './ChartPanelGrid';
import { RunGroupingControl } from './RunGroupingControl';
import { isCompleteGrouping } from '../../lib/runGrouping';
import { RunAnalysisPanel } from '../analysis/RunAnalysisPanel';
import { trackingApi } from '../../api/tracking';
import { Loading } from '../Feedback';
import { useChartDistributionOptions } from '../../hooks/useChartDistributionOptions';
import { useChartPanelLayout } from '../../hooks/useChartPanelLayout';
import { useQuery } from '../../hooks/useQuery';
import { createDefaultLayout, layoutGroupBy, setPanelsGroupBy } from '../../lib/chartPanelLayout';
import { getRunChartKeys } from '../../lib/runChartKeys';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';

/** 検索から描くRunの数。これより多いと、1つの図で線が互いを隠してしまう。 */
export const RUN_LIST_CHART_LIMIT = 50;

type ChartTarget = 'top' | 'selected';
export type RunSearchConditions = Omit<RunSearchRequest, 'limit' | 'cursor'>;

/**
 * Runの一覧の上の図。選んだRunか検索の上位を、パネルごとに重ねて描く。グループ化したときは、
 * 代わりに検索全体の各グループの平均と範囲を描く。分布のパネルは既定で対象を平均し、グループ化は
 * 対象をまとめる分布のパネルにだけ当たる。図の領域は最初は1段ほどの高さで中をスクロールし、
 * 図を開いてもRunの表が画面から押し出されないようにする。
 */
export function RunListCharts({
  projectId,
  conditions,
  selectedIds,
  pageRuns,
}: {
  projectId: string;
  conditions: RunSearchConditions;
  selectedIds: string[];
  pageRuns: readonly Run[];
}) {
  useLocale();
  const id = useId();
  const [target, setTarget] = useState<ChartTarget>('top');
  const [isAreaExpanded, setIsAreaExpanded] = useState(false);
  const conditionsKey = JSON.stringify(conditions);
  const topRuns = useQuery({ key: `${projectId}:run-list-charts:${conditionsKey}`, load: (signal) =>
    trackingApi.searchRuns(projectId, { ...conditions, limit: RUN_LIST_CHART_LIMIT }, signal),
  });
  const topItems = useMemo(() => topRuns.value?.items ?? [], [topRuns.value]);
  const knownRuns = useMemo(() => {
    const byId = new Map([...topItems, ...pageRuns].map((run) => [run.id, run]));
    return [...byId.values()];
  }, [topItems, pageRuns]);
  const runIds = target === 'top' ? topItems.map((run) => run.id) : selectedIds;
  const drawnRuns = knownRuns.filter((run) => runIds.includes(run.id));
  const keys = useMemo(() => getRunChartKeys(knownRuns), [knownRuns]);
  const selection = useMemo(
    () =>
      target === 'top' ? { search: conditions } : selectedIds.length ? { runIds: selectedIds } : null,
    [target, conditions, selectedIds],
  );
  const live = drawnRuns.some((run) => run.status === 'running');
  const { distributions, distributionKeys, isLoading } = useChartDistributionOptions({
    projectId,
    selection,
    // 平均は量でも評価値でも断られない。合計は評価値のkeyでAPIが断る。
    defaultCombine: 'mean',
    live,
  });
  const defaultLayout = useMemo(
    () =>
      createDefaultLayout({
        metricKeys: keys.metricKeys,
        distributionKeys,
        distributionCombine: 'mean',
        createId: (index) => `default-${index}`,
      }),
    [keys.metricKeys, distributionKeys],
  );
  const { layout, isCustomized, updateLayout, resetLayout } = useChartPanelLayout(
    projectId,
    'runList',
    defaultLayout,
  );
  // 全パネルのグループ化。キーの無いタグ・パラメータは、キーが入力されるまでここで待つ。
  const appliedGrouping = layoutGroupBy(layout);
  const [groupingDraft, setGroupingDraft] = useState<RunGroupBy | undefined>();
  const grouping = groupingDraft ?? appliedGrouping;
  function changeGrouping(value: RunGroupBy | undefined) {
    setGroupingDraft(value);
    if (value === undefined || isCompleteGrouping(value))
      updateLayout((current) => setPanelsGroupBy(current, value));
  }
  // 新しいパネルと編集したパネルは、ページで選んだグループ化に従う。
  const changeLayout: ChartLayoutChange = (change) =>
    updateLayout((current) => setPanelsGroupBy(change(current), appliedGrouping));

  return (
    <div className="run-list-charts">
      <div id={`${id}-visuals`} className={`run-list-visuals ${isAreaExpanded ? '' : 'limited'}`.trim()}>
        {isLoading && !isCustomized ? (
          <Loading />
        ) : (
          <ChartPanelGrid
            projectId={projectId}
            layout={layout}
            source={{
              runIds,
              // グループは検索全体を対象にする。選んだRunは、その中だけでグループ化する。
              ...(target === 'top' ? { search: conditions } : {}),
            }}
            runLabels={Object.fromEntries(knownRuns.map((run) => [run.id, run.name]))}
            live={live}
            metricKeys={keys.metricKeys}
            distributions={distributions}
            groupingEnabled
            onLayoutChange={changeLayout}
            {...(isCustomized ? { onResetLayout: resetLayout } : {})}
            toolbar={
              <>
                <label className="toolbar-item" htmlFor={`${id}-target`}>
                  <span>{text.chartTarget}</span>
                  <select
                    id={`${id}-target`}
                    value={target}
                    onChange={(event) => setTarget(event.target.value as ChartTarget)}
                  >
                    <option value="top">{textTemplates.chartTopRuns(RUN_LIST_CHART_LIMIT)}</option>
                    <option value="selected">{textTemplates.chartSelectedRuns(selectedIds.length)}</option>
                  </select>
                </label>
                <RunGroupingControl
                  value={grouping}
                  tagKeys={keys.tagKeys}
                  paramKeys={keys.paramKeys}
                  onChange={changeGrouping}
                />
                {isCompleteGrouping(grouping) && (
                  <span className="muted">{text.chartGroupingAppliesToAll}</span>
                )}
              </>
            }
          />
        )}
        <aside className="run-list-analysis">
          <RunAnalysisPanel projectId={projectId} runSet={{ search: conditions }} />
        </aside>
      </div>
      <button
        type="button"
        className="button small run-list-visuals-toggle"
        aria-expanded={isAreaExpanded}
        aria-controls={`${id}-visuals`}
        onClick={() => setIsAreaExpanded(!isAreaExpanded)}
      >
        {isAreaExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {isAreaExpanded ? text.chartAreaCollapse : text.chartAreaExpand}
      </button>
    </div>
  );
}
