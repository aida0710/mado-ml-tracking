import {
  DISTRIBUTION_PANEL_DEFAULT_MAX_CATEGORIES,
  type ChartPanelConfig,
  type ChartPanelLayout,
  type ChartSmoothing,
  type ChartXAxis,
  type DistributionChartPanelConfig,
  type DistributionCombine,
  type LineChartPanelConfig,
  type RunGroupBy,
} from '@mmt/contracts';

// 12列のグリッドでのパネルの配置。純粋な関数で、どの変更も新しいレイアウトを返す。そのパネルは
// 重ならず、収まる限り上へ詰めるので、パネルを消しても穴が残らない。

export const CHART_GRID_COLUMNS = 12;
/** 線がこれより多いとパネルが読めなくなる。エディタはここで選択を止める。 */
export const MAX_PANEL_METRIC_KEYS = 10;
/** これが無いと、メトリクスの多いRunは数百のパネルと1つの巨大な系列の要求で開いてしまう。 */
export const MAX_DEFAULT_PANELS = 24;
/** 新しいパネルの最初のx軸と平滑化。W&Bの学習曲線の既定の表示。 */
export const DEFAULT_PANEL_X_AXIS: ChartXAxis = { kind: 'step' };
export const DEFAULT_PANEL_SMOOTHING: ChartSmoothing = { kind: 'none', weight: 0 };

export const PANEL_WIDTHS = { third: 4, half: 6, full: 12 } as const;
export type PanelWidth = keyof typeof PANEL_WIDTHS;
/** グリッドの行数。1行の高さはCHART_ROW_HEIGHT_PX（ChartPanel.tsx）で、styles/chartPanels.cssに渡る。 */
export const PANEL_HEIGHTS = { normal: 2, tall: 3 } as const;
export type PanelHeight = keyof typeof PANEL_HEIGHTS;
export type PanelMoveDirection = 'up' | 'down' | 'left' | 'right';
const DEFAULT_LINE_PANEL_SIZE = { w: PANEL_WIDTHS.third, h: PANEL_HEIGHTS.normal };
/** 横棒はラベルの列と棒の両方に幅が要り、既定の20本を読める高さも要る。 */
const DEFAULT_DISTRIBUTION_PANEL_SIZE = { w: PANEL_WIDTHS.half, h: PANEL_HEIGHTS.tall };

type PanelRect = ChartPanelConfig['layout'];
export type NewLineChartPanel = Omit<LineChartPanelConfig, 'id' | 'layout'>;
export type NewDistributionChartPanel = Omit<DistributionChartPanelConfig, 'id' | 'layout'>;
/** 配置とidの無いパネルの中身。種類ごとに項目が違うので、種類ごとのOmitのunionにする。 */
export type NewChartPanel = NewLineChartPanel | NewDistributionChartPanel;

export const emptyChartPanelLayout = (): ChartPanelLayout => ({
  version: 1,
  columns: CHART_GRID_COLUMNS,
  panels: [],
});

export function createLinePanelConfig(metricKeys: string[], title?: string): NewLineChartPanel {
  return {
    kind: 'line',
    ...(title ? { title } : {}),
    metricKeys: metricKeys.slice(0, MAX_PANEL_METRIC_KEYS),
    xAxis: DEFAULT_PANEL_X_AXIS,
    yScale: 'linear',
    smoothing: DEFAULT_PANEL_SMOOTHING,
    showRange: true,
  };
}

/** 分布のkeyの最新の記録の棒グラフ。`combine`は対象をまとめるか（ページの既定）。 */
export function createDistributionPanelConfig(
  distributionKey: string,
  combine: DistributionCombine = 'none',
): NewDistributionChartPanel {
  return {
    kind: 'distribution',
    distributionKey,
    display: 'bars',
    xAxis: 'step',
    combine,
    valueMode: 'value',
    sort: 'value_desc',
    maxCategories: DISTRIBUTION_PANEL_DEFAULT_MAX_CATEGORIES,
  };
}

export const isLinePanel = (panel: ChartPanelConfig): panel is LineChartPanelConfig =>
  panel.kind === 'line';

/**
 * ページ全体のグループ化（Runの一覧の操作）を当てるパネル。分布のパネルは対象をまとめるもの
 * （合計・平均）だけで、Runごとの棒にgroupByを付けるとAPIが422で断る。
 */
export const acceptsPageGrouping = (panel: ChartPanelConfig): boolean =>
  panel.kind === 'line' || panel.combine !== 'none';

const overlaps = (left: PanelRect, right: PanelRect) =>
  left.x < right.x + right.w &&
  right.x < left.x + left.w &&
  left.y < right.y + right.h &&
  right.y < left.y + left.h;

const readingOrder = (left: ChartPanelConfig, right: ChartPanelConfig) =>
  left.layout.y - right.layout.y || left.layout.x - right.layout.x;

/**
 * パネルを順に置き、重なるものがあればその下へ押し下げてから、全パネルを収まる限り上へ詰める。
 * `priorityId`は求めた位置を保ち、ほかのパネルがそれに譲る。
 */
export function settlePanels(panels: ChartPanelConfig[], priorityId?: string): ChartPanelConfig[] {
  const ordered = [...panels].sort(
    (left, right) =>
      Number(right.id === priorityId) - Number(left.id === priorityId) || readingOrder(left, right),
  );
  const placed: ChartPanelConfig[] = [];
  for (const panel of ordered) {
    const rect = { ...panel.layout };
    for (;;) {
      const blockers = placed.filter((other) => overlaps(rect, other.layout));
      if (!blockers.length) break;
      rect.y = Math.max(...blockers.map((other) => other.layout.y + other.layout.h));
    }
    placed.push({ ...panel, layout: rect });
  }
  return compactPanels(placed);
}

function compactPanels(panels: ChartPanelConfig[]): ChartPanelConfig[] {
  const compacted: ChartPanelConfig[] = [];
  for (const panel of [...panels].sort(readingOrder)) {
    const rect = { ...panel.layout };
    while (rect.y > 0 && !compacted.some((other) => overlaps({ ...rect, y: rect.y - 1 }, other.layout)))
      rect.y -= 1;
    compacted.push({ ...panel, layout: rect });
  }
  return compacted.sort(readingOrder);
}

const withPanels = (layout: ChartPanelLayout, panels: ChartPanelConfig[]): ChartPanelLayout => ({
  ...layout,
  panels,
});

/** 読む順（上の行から、行の中は左から右）で最初に空いている位置。 */
export function findFreePosition(
  panels: ChartPanelConfig[],
  size: { w: number; h: number },
): PanelRect {
  const bottom = Math.max(0, ...panels.map((panel) => panel.layout.y + panel.layout.h));
  for (let y = 0; y <= bottom; y += 1)
    for (let x = 0; x + size.w <= CHART_GRID_COLUMNS; x += 1) {
      const rect = { x, y, ...size };
      if (!panels.some((panel) => overlaps(rect, panel.layout))) return rect;
    }
  return { x: 0, y: bottom, ...size };
}

/** 読む順で最初に空いている位置へパネルを足す。大きさを省けば種類ごとの既定の大きさ。 */
export function addPanel(
  layout: ChartPanelLayout,
  panel: NewChartPanel,
  options: { id: string; width?: PanelWidth; height?: PanelHeight },
): ChartPanelLayout {
  const defaultSize = panel.kind === 'distribution' ? DEFAULT_DISTRIBUTION_PANEL_SIZE : DEFAULT_LINE_PANEL_SIZE;
  const size = {
    w: options.width ? PANEL_WIDTHS[options.width] : defaultSize.w,
    h: options.height ? PANEL_HEIGHTS[options.height] : defaultSize.h,
  };
  const rect = findFreePosition(layout.panels, size);
  return withPanels(layout, [...layout.panels, { ...panel, id: options.id, layout: rect }]);
}

export function removePanel(layout: ChartPanelLayout, panelId: string): ChartPanelLayout {
  return withPanels(layout, compactPanels(layout.panels.filter((panel) => panel.id !== panelId)));
}

/** パネルの中身を置き換える。種類を変えたときに前の種類の項目が残らないよう、idと配置だけを引き継ぐ。 */
export function updatePanel(
  layout: ChartPanelLayout,
  panelId: string,
  contents: NewChartPanel,
): ChartPanelLayout {
  return withPanels(
    layout,
    layout.panels.map((panel) =>
      panel.id === panelId ? { ...contents, id: panel.id, layout: panel.layout } : panel,
    ),
  );
}

export function resizePanel(
  layout: ChartPanelLayout,
  panelId: string,
  size: { width?: PanelWidth; height?: PanelHeight },
): ChartPanelLayout {
  const panels = layout.panels.map((panel) => {
    if (panel.id !== panelId) return panel;
    const w = size.width ? PANEL_WIDTHS[size.width] : panel.layout.w;
    const h = size.height ? PANEL_HEIGHTS[size.height] : panel.layout.h;
    return { ...panel, layout: { x: Math.min(panel.layout.x, CHART_GRID_COLUMNS - w), y: panel.layout.y, w, h } };
  });
  return withPanels(layout, settlePanels(panels, panelId));
}

const sharesRows = (left: PanelRect, right: PanelRect) =>
  left.y < right.y + right.h && right.y < left.y + left.h;
const sharesColumns = (left: PanelRect, right: PanelRect) =>
  left.x < right.x + right.w && right.x < left.x + left.w;

/** `rect`の指定した側で最も近い隣のパネル。端ならundefined。 */
function findNeighbor(
  panels: ChartPanelConfig[],
  rect: PanelRect,
  direction: PanelMoveDirection,
): ChartPanelConfig | undefined {
  const candidates = panels.filter((panel) => {
    const other = panel.layout;
    if (direction === 'left') return sharesRows(rect, other) && other.x + other.w <= rect.x;
    if (direction === 'right') return sharesRows(rect, other) && other.x >= rect.x + rect.w;
    if (direction === 'up') return sharesColumns(rect, other) && other.y + other.h <= rect.y;
    return sharesColumns(rect, other) && other.y >= rect.y + rect.h;
  });
  const distance = (panel: ChartPanelConfig) => {
    const other = panel.layout;
    if (direction === 'left') return rect.x - (other.x + other.w);
    if (direction === 'right') return other.x - (rect.x + rect.w);
    if (direction === 'up') return rect.y - (other.y + other.h);
    return other.y - (rect.y + rect.h);
  };
  return candidates.sort((left, right) => distance(left) - distance(right))[0];
}

/**
 * パネルをその側の隣と入れ替える。そこへドラッグする操作のキーボード版。隣が無いとき、
 * 横の移動はパネルをグリッドの端まで寄せ、縦の移動は動かない。
 */
export function movePanel(
  layout: ChartPanelLayout,
  panelId: string,
  direction: PanelMoveDirection,
): ChartPanelLayout {
  const moving = layout.panels.find((panel) => panel.id === panelId);
  if (!moving) return layout;
  const rect = moving.layout;
  const neighbor = findNeighbor(layout.panels, rect, direction);
  const moved = new Map<string, PanelRect>();
  if (direction === 'left' || direction === 'right') {
    if (neighbor) {
      const leftX = Math.min(rect.x, neighbor.layout.x);
      const [first, second] = direction === 'left' ? [rect, neighbor.layout] : [neighbor.layout, rect];
      const firstId = direction === 'left' ? moving.id : neighbor.id;
      const secondId = direction === 'left' ? neighbor.id : moving.id;
      moved.set(firstId, { ...first, x: leftX });
      moved.set(secondId, { ...second, x: Math.min(leftX + first.w, CHART_GRID_COLUMNS - second.w) });
    } else {
      const edgeX = direction === 'left' ? 0 : CHART_GRID_COLUMNS - rect.w;
      if (edgeX === rect.x) return layout;
      moved.set(moving.id, { ...rect, x: edgeX });
    }
  } else {
    if (!neighbor) return layout;
    if (direction === 'up') moved.set(moving.id, { ...rect, y: neighbor.layout.y });
    else moved.set(neighbor.id, { ...neighbor.layout, y: rect.y });
  }
  const panels = layout.panels.map((panel) => {
    const next = moved.get(panel.id);
    return next ? { ...panel, layout: next } : panel;
  });
  // 隣の行への縦の移動では、上の位置に入ったパネルを優先し、ほかがそれに譲る。
  const priorityId = direction === 'down' && neighbor ? neighbor.id : moving.id;
  return withPanels(layout, settlePanels(panels, priorityId));
}

function withGroupBy(panel: ChartPanelConfig, groupBy: RunGroupBy | undefined): ChartPanelConfig {
  const { groupBy: _previous, ...rest } = panel;
  const ungrouped = rest as ChartPanelConfig;
  return groupBy && acceptsPageGrouping(ungrouped) ? { ...ungrouped, groupBy } : ungrouped;
}

/**
 * 1つのグループ化を、それを当てられる全パネル（acceptsPageGrouping）に設定する。Runの一覧の
 * グループ化の操作が、全部の図に設定する。当てられないパネルからはgroupByを外す。
 */
export function setPanelsGroupBy(
  layout: ChartPanelLayout,
  groupBy: RunGroupBy | undefined,
): ChartPanelLayout {
  return withPanels(
    layout,
    layout.panels.map((panel) => withGroupBy(panel, groupBy)),
  );
}

/** ページ全体のグループ化。それを当てる最初のパネルのもの（どのパネルも同じものを持つ）。 */
export const layoutGroupBy = (layout: ChartPanelLayout): RunGroupBy | undefined =>
  layout.panels.find(acceptsPageGrouping)?.groupBy;

/** キーが属する区分。最初の'/'より前の部分で、W&Bが`train/`と`eval/`をまとめるのと同じ。 */
export function metricKeySection(key: string): string {
  const slash = key.indexOf('/');
  return slash > 0 ? key.slice(0, slash) : '';
}

/**
 * 既定の配置。分布のkeyごとに1つのパネルを先に並べ、続けてメトリクスのキーごとに1つのパネルを
 * 置く。メトリクスは同じprefixのキーを横に並べ、prefixごとに新しい行から始める（prefixの無いキーが
 * 先頭）。全体でMAX_DEFAULT_PANELSで止める。`distributionCombine`は分布のパネルのまとめ方で、
 * Runが多いページ（Runの一覧）は対象をまとめる。
 */
export function createDefaultLayout({
  metricKeys,
  distributionKeys = [],
  distributionCombine = 'none',
  createId,
}: {
  metricKeys: readonly string[];
  distributionKeys?: readonly string[];
  distributionCombine?: DistributionCombine;
  createId: (index: number) => string;
}): ChartPanelLayout {
  const panels: ChartPanelConfig[] = [];
  const bottom = () => Math.max(0, ...panels.map((panel) => panel.layout.y + panel.layout.h));
  const placeRow = (contents: readonly NewChartPanel[], size: { w: number; h: number }) => {
    const rowStart = bottom();
    const perRow = CHART_GRID_COLUMNS / size.w;
    for (const [index, panel] of contents.entries()) {
      if (panels.length >= MAX_DEFAULT_PANELS) return;
      panels.push({
        ...panel,
        id: createId(panels.length),
        layout: {
          x: (index % perRow) * size.w,
          y: rowStart + Math.floor(index / perRow) * size.h,
          ...size,
        },
      });
    }
  };
  placeRow(
    sortedUnique(distributionKeys).map((key) => createDistributionPanelConfig(key, distributionCombine)),
    DEFAULT_DISTRIBUTION_PANEL_SIZE,
  );
  const sections = new Map<string, string[]>();
  for (const key of sortedUnique(metricKeys)) {
    const section = metricKeySection(key);
    sections.set(section, [...(sections.get(section) ?? []), key]);
  }
  const ordered = [...sections.entries()].sort(([left], [right]) =>
    left === '' ? -1 : right === '' ? 1 : left.localeCompare(right),
  );
  for (const [, keys] of ordered)
    placeRow(
      keys.map((key) => createLinePanelConfig([key])),
      DEFAULT_LINE_PANEL_SIZE,
    );
  return withPanels(emptyChartPanelLayout(), panels);
}

const sortedUnique = (keys: readonly string[]) =>
  [...new Set(keys)].sort((left, right) => left.localeCompare(right));

/** 線のパネルが描くすべてのメトリクスのキー（最初に使った順）。系列の要求はこれを求める。 */
export const getPanelMetricKeys = (layout: ChartPanelLayout) => [
  ...new Set(layout.panels.filter(isLinePanel).flatMap((panel) => panel.metricKeys)),
];
