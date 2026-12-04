import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Move,
  Settings2,
  Trash2,
} from 'lucide-react';
import type { ChartXAxis, MetricXRange } from '@mmt/contracts';
import type { ChartDistributionOptions, ChartPanelProps, MetricsChartMarker } from './chartProps';
import {
  ChartPanelEditor,
  type ChartGroupingOptions,
  type ChartPanelViewSettings,
} from './ChartPanelEditor';
import { DistributionChartPanelContent } from './DistributionChartPanelContent';
import { LineChartPanelContent } from './LineChartPanelContent';
import { BreakableKey } from '../BreakableKey';
import type { DistributionPlanData } from '../../api/distributionPlans';
import type { ChartPlanData, ChartRunSource } from '../../hooks/useChartPanelData';
import type { QueryState } from '../../hooks/useQuery';
import {
  PANEL_HEIGHTS,
  PANEL_WIDTHS,
  type PanelHeight,
  type PanelMoveDirection,
  type PanelWidth,
} from '../../lib/chartPanelLayout';
import { detailsPopoverHandlers } from '../../lib/detailsPopover';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';
import { formatList } from '../../i18n/textJoining';

/** グリッドの1行の高さ。パネルはPANEL_HEIGHTSの行数にまたがる。 */
export const CHART_ROW_HEIGHT_PX = 150;
/** プロット領域の周りの、見出し、余白、図の凡例とフッターの行。 */
const PANEL_CHROME_PX = 110;
const DEFAULT_VIEW_SETTINGS: ChartPanelViewSettings = { xScale: 'linear', showRaw: true };

const widthLabels: Record<PanelWidth, string> = {
  get third() { return text.chartWidthThird; },
  get half() { return text.chartWidthHalf; },
  get full() { return text.chartWidthFull; },
};
/**
 * 開いた［配置］のメニューを見える位置まで送る。図の領域は高さに上限があって中でスクロールするので、
 * 領域の下の端近くのパネルで開くと、メニューの下が領域の外に隠れる。
 */
function revealOpenedMenu(details: HTMLDetailsElement) {
  if (details.open) details.lastElementChild?.scrollIntoView({ block: 'nearest' });
}
const getMoveButtons = (): Array<[PanelMoveDirection, string, typeof ArrowUp]> => [
  ['up', text.moveChartUp, ArrowUp],
  ['down', text.moveChartDown, ArrowDown],
  ['left', text.moveChartLeft, ArrowLeft],
  ['right', text.moveChartRight, ArrowRight],
];

/** 配置の操作。ページがパネルを固定する場所（システムメトリクス）では無い。 */
export interface ChartPanelPlacement {
  onMove: (direction: PanelMoveDirection) => void;
  onResize: (size: { width?: PanelWidth; height?: PanelHeight }) => void;
}

export interface ChartPanelViewProps extends ChartPanelProps {
  /** グリッドで共有する線の応答。無いとき（またはズーム中）は、パネルが自分で取得する。 */
  shared?: QueryState<Record<string, ChartPlanData>>;
  /** グリッドで共有する分布の応答。無いときは、パネルが自分で取得する。 */
  sharedDistributions?: QueryState<Record<string, DistributionPlanData>>;
  search?: ChartRunSource['search'];
  /** パネルの編集画面とメトリクスのx軸に選択肢として出すメトリクスのキー。 */
  metricKeys: readonly string[];
  /** 編集画面で分布のパネルを選べるようにする。 */
  distributions?: ChartDistributionOptions;
  /** 編集画面に出す。これがあればgroupingEnabledも真とみなす。 */
  grouping?: ChartGroupingOptions;
  /** 保存したグループ化を描くかどうか。falseならRunごとに描く（単一のRun）。 */
  groupingEnabled?: boolean;
  markersFor?: (xAxis: ChartXAxis) => MetricsChartMarker[];
  placement?: ChartPanelPlacement;
}

/** グリッドの1つの図。パネルの操作を持つ見出しと、パネルの種類ごとの図（線か分布）。 */
export function ChartPanel({
  projectId,
  config,
  runIds,
  runLabels = {},
  live = false,
  onConfigChange,
  onRemove,
  shared,
  sharedDistributions,
  search,
  metricKeys,
  distributions,
  grouping,
  groupingEnabled = grouping !== undefined,
  markersFor,
  placement,
}: ChartPanelViewProps) {
  useLocale();
  const [view, setView] = useState(DEFAULT_VIEW_SETTINGS);
  const [zoom, setZoom] = useState<MetricXRange | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const source = { runIds, ...(search ? { search } : {}) };
  const title =
    config.title || (config.kind === 'line' ? formatList(config.metricKeys) : config.distributionKey);
  const chartHeight = config.layout.h * CHART_ROW_HEIGHT_PX - PANEL_CHROME_PX;
  const currentWidth = (Object.keys(PANEL_WIDTHS) as PanelWidth[]).find(
    (width) => PANEL_WIDTHS[width] === config.layout.w,
  );
  const isTall = config.layout.h >= PANEL_HEIGHTS.tall;

  return (
    <article className="chart-panel" aria-label={title}>
      <header className="chart-panel-header">
        <h3 title={title}>
          <BreakableKey text={title} />
        </h3>
        <div className="chart-panel-actions">
          {placement && (
            <details
              className="chart-panel-placement"
              {...detailsPopoverHandlers}
              onToggle={(event) => revealOpenedMenu(event.currentTarget)}
            >
              <summary className="icon-button" aria-label={text.chartLayoutActions} title={text.chartLayoutActions}>
                <Move size={15} />
              </summary>
              <div className="chart-placement-menu">
                <div className="chart-move-buttons">
                  {getMoveButtons().map(([direction, label, Icon]) => (
                    <button
                      key={direction}
                      type="button"
                      className="icon-button"
                      aria-label={label}
                      title={label}
                      onClick={() => placement.onMove(direction)}
                    >
                      <Icon size={15} />
                    </button>
                  ))}
                </div>
                <div className="chart-size-buttons" role="group" aria-label={text.chartLayoutActions}>
                  {(Object.keys(PANEL_WIDTHS) as PanelWidth[]).map((width) => (
                    <button
                      key={width}
                      type="button"
                      className={`button small ${currentWidth === width ? 'active' : ''}`}
                      aria-pressed={currentWidth === width}
                      onClick={() => placement.onResize({ width })}
                    >
                      {widthLabels[width]}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`button small ${isTall ? 'active' : ''}`}
                    aria-pressed={isTall}
                    onClick={() => placement.onResize({ height: isTall ? 'normal' : 'tall' })}
                  >
                    {text.chartHeightTall}
                  </button>
                </div>
              </div>
            </details>
          )}
          {onConfigChange && (
            <button
              type="button"
              className="icon-button"
              aria-label={text.editChart}
              title={text.editChart}
              onClick={() => setIsEditing(true)}
            >
              <Settings2 size={15} />
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              className="icon-button"
              aria-label={text.removeChart}
              title={text.removeChart}
              onClick={onRemove}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </header>
      {config.kind === 'line' ? (
        <LineChartPanelContent
          projectId={projectId}
          config={config}
          source={source}
          runLabels={runLabels}
          live={live}
          shared={shared}
          groupingEnabled={groupingEnabled}
          view={view}
          zoom={zoom}
          onZoom={setZoom}
          markersFor={markersFor}
          height={chartHeight}
        />
      ) : (
        <DistributionChartPanelContent
          projectId={projectId}
          config={config}
          source={source}
          runLabels={runLabels}
          live={live}
          shared={sharedDistributions}
          groupingEnabled={groupingEnabled}
          height={chartHeight}
        />
      )}
      {isEditing && onConfigChange && (
        <ChartPanelEditor
          dialogTitle={text.editChart}
          initial={{ panel: config, view }}
          metricKeys={metricKeys}
          {...(distributions ? { distributions } : {})}
          {...(grouping ? { grouping } : {})}
          onClose={() => setIsEditing(false)}
          onSave={(draft) => {
            setIsEditing(false);
            setView(draft.view);
            setZoom(null);
            onConfigChange(draft.panel);
          }}
        />
      )}
    </article>
  );
}
