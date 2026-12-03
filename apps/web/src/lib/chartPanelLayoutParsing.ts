import {
  DISTRIBUTION_KEY_MAX_LENGTH,
  DISTRIBUTION_PANEL_MAX_CATEGORIES,
  type ChartPanelConfig,
  type ChartPanelLayout,
  type ChartPanelPlacement,
  type ChartSmoothing,
  type ChartXAxis,
  type DistributionChartPanelConfig,
  type LineChartPanelConfig,
  type RunGroupBy,
} from '@mmt/contracts';
import {
  CHART_GRID_COLUMNS,
  emptyChartPanelLayout,
  MAX_PANEL_METRIC_KEYS,
  settlePanels,
} from './chartPanelLayout';

// 保存したJSON（このブラウザの保存領域と保存ビュー）のパネルの配置の検証。

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const isOneOf = <T extends string>(value: unknown, choices: readonly T[]): value is T =>
  typeof value === 'string' && (choices as readonly string[]).includes(value);

const X_AXIS_KINDS = ['step', 'relative_time', 'wall_time', 'metric'] as const;
const SMOOTHING_KINDS = ['none', 'ema', 'gaussian', 'running_average'] as const;
const GROUP_KINDS = ['tag', 'param', 'experiment'] as const;
const DISTRIBUTION_DISPLAYS = ['bars', 'lines'] as const;
const DISTRIBUTION_X_AXES = ['step', 'wall_time'] as const;
const DISTRIBUTION_COMBINES = ['none', 'sum', 'mean'] as const;
const DISTRIBUTION_VALUE_MODES = ['value', 'share'] as const;
const DISTRIBUTION_SORTS = ['value_desc', 'value_asc', 'label'] as const;

function parseXAxis(value: unknown): ChartXAxis | null {
  if (!isRecord(value) || !isOneOf(value.kind, X_AXIS_KINDS)) return null;
  if (value.kind !== 'metric') return { kind: value.kind };
  return typeof value.metricKey === 'string' && value.metricKey
    ? { kind: 'metric', metricKey: value.metricKey }
    : null;
}

function parseSmoothing(value: unknown): ChartSmoothing | null {
  if (!isRecord(value) || !isOneOf(value.kind, SMOOTHING_KINDS)) return null;
  const weight = value.weight;
  if (typeof weight !== 'number' || !(weight >= 0 && weight <= 1)) return null;
  return { kind: value.kind, weight };
}

function parseGroupBy(value: unknown): RunGroupBy | null {
  if (!isRecord(value) || !isOneOf(value.kind, GROUP_KINDS)) return null;
  if (value.kind === 'experiment') return { kind: 'experiment' };
  return typeof value.key === 'string' && value.key ? { kind: value.kind, key: value.key } : null;
}

function parseRect(value: unknown): ChartPanelPlacement | null {
  if (!isRecord(value)) return null;
  const { x, y, w, h } = value;
  if (!isInteger(w, 1, CHART_GRID_COLUMNS) || !isInteger(x, 0, CHART_GRID_COLUMNS - w)) return null;
  if (!isInteger(y, 0, Number.MAX_SAFE_INTEGER) || !isInteger(h, 1, Number.MAX_SAFE_INTEGER))
    return null;
  return { x, y, w, h };
}

/** どの種類のパネルにもある項目。`groupBy`は無ければundefined、壊れていればnull。 */
function parseCommonFields(value: Record<string, unknown>) {
  if (typeof value.id !== 'string' || !value.id) return null;
  if (value.title !== undefined && typeof value.title !== 'string') return null;
  const layout = parseRect(value.layout);
  const groupBy = value.groupBy === undefined ? undefined : parseGroupBy(value.groupBy);
  if (!layout || groupBy === null) return null;
  return {
    id: value.id,
    ...(value.title ? { title: value.title } : {}),
    ...(groupBy ? { groupBy } : {}),
    layout,
  };
}

function parseLinePanel(value: Record<string, unknown>): LineChartPanelConfig | null {
  const common = parseCommonFields(value);
  const keys = value.metricKeys;
  if (
    !common ||
    !Array.isArray(keys) ||
    keys.length < 1 ||
    keys.length > MAX_PANEL_METRIC_KEYS ||
    !keys.every((key) => typeof key === 'string' && key)
  )
    return null;
  if (value.yScale !== 'linear' && value.yScale !== 'log') return null;
  if (typeof value.showRange !== 'boolean') return null;
  const xAxis = parseXAxis(value.xAxis);
  const smoothing = parseSmoothing(value.smoothing);
  if (!xAxis || !smoothing) return null;
  return {
    ...common,
    kind: 'line',
    metricKeys: [...new Set(keys as string[])],
    xAxis,
    yScale: value.yScale,
    smoothing,
    showRange: value.showRange,
  };
}

function parseDistributionPanel(value: Record<string, unknown>): DistributionChartPanelConfig | null {
  const common = parseCommonFields(value);
  const key = value.distributionKey;
  if (!common || typeof key !== 'string' || !key || key.length > DISTRIBUTION_KEY_MAX_LENGTH)
    return null;
  if (
    !isOneOf(value.display, DISTRIBUTION_DISPLAYS) ||
    !isOneOf(value.xAxis, DISTRIBUTION_X_AXES) ||
    !isOneOf(value.combine, DISTRIBUTION_COMBINES) ||
    !isOneOf(value.valueMode, DISTRIBUTION_VALUE_MODES) ||
    !isOneOf(value.sort, DISTRIBUTION_SORTS) ||
    !isInteger(value.maxCategories, 1, DISTRIBUTION_PANEL_MAX_CATEGORIES)
  )
    return null;
  // Runごとの棒はグループにしない。APIもこの組を断る。
  if (common.groupBy && value.combine === 'none') return null;
  return {
    ...common,
    kind: 'distribution',
    distributionKey: key,
    display: value.display,
    xAxis: value.xAxis,
    combine: value.combine,
    valueMode: value.valueMode,
    sort: value.sort,
    maxCategories: value.maxCategories,
  };
}

function parsePanel(value: unknown): ChartPanelConfig | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'line') return parseLinePanel(value);
  if (value.kind === 'distribution') return parseDistributionPanel(value);
  return null;
}

/**
 * 保存されたレイアウトは、全パネルが正しいときだけ受け入れる。一部が壊れたレイアウトは、黙って
 * パネルを失うのでなく、まるごと拒む。手で編集したレイアウトの重なりは解消する。
 */
export function parseChartPanelLayout(value: unknown): ChartPanelLayout | null {
  if (!isRecord(value) || value.version !== 1 || value.columns !== CHART_GRID_COLUMNS) return null;
  if (!Array.isArray(value.panels)) return null;
  const panels: ChartPanelConfig[] = [];
  for (const item of value.panels) {
    const panel = parsePanel(item);
    if (!panel || panels.some((other) => other.id === panel.id)) return null;
    panels.push(panel);
  }
  return { ...emptyChartPanelLayout(), panels: settlePanels(panels) };
}
