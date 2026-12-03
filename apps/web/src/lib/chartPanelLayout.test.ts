import { describe, expect, it } from 'vitest';
import type { ChartPanelConfig, ChartPanelLayout, LineChartPanelConfig } from '@mmt/contracts';
import {
  addPanel,
  createDefaultLayout,
  createDistributionPanelConfig,
  createLinePanelConfig,
  emptyChartPanelLayout,
  getPanelMetricKeys,
  layoutGroupBy,
  MAX_DEFAULT_PANELS,
  movePanel,
  removePanel,
  resizePanel,
  setPanelsGroupBy,
  updatePanel,
} from './chartPanelLayout';

const panel = (id: string, layout: ChartPanelConfig['layout'], keys = [id]): LineChartPanelConfig => ({
  ...createLinePanelConfig(keys),
  id,
  layout,
});
const distributionPanel = (
  id: string,
  layout: ChartPanelConfig['layout'],
  combine: 'none' | 'sum' | 'mean' = 'none',
): ChartPanelConfig => ({ ...createDistributionPanelConfig(id, combine), id, layout });
const layoutOf = (...panels: ChartPanelConfig[]): ChartPanelLayout => ({
  ...emptyChartPanelLayout(),
  panels,
});
const positions = (layout: ChartPanelLayout) =>
  Object.fromEntries(layout.panels.map((item) => [item.id, item.layout]));

describe('addPanel', () => {
  it('places a new panel in the first free cell of the top row', () => {
    const layout = layoutOf(panel('a', { x: 0, y: 0, w: 4, h: 2 }), panel('c', { x: 8, y: 0, w: 4, h: 2 }));
    const added = addPanel(layout, createLinePanelConfig(['loss']), { id: 'b' });
    expect(positions(added).b).toEqual({ x: 4, y: 0, w: 4, h: 2 });
  });

  it('starts a new row below when no row has room for the width', () => {
    const layout = layoutOf(panel('a', { x: 0, y: 0, w: 6, h: 2 }), panel('b', { x: 6, y: 0, w: 4, h: 2 }));
    const added = addPanel(layout, createLinePanelConfig(['loss']), { id: 'c', width: 'half' });
    expect(positions(added).c).toEqual({ x: 0, y: 2, w: 6, h: 2 });
  });

  it('gives a distribution panel half the width and the tall height by default', () => {
    const added = addPanel(emptyChartPanelLayout(), createDistributionPanelConfig('language_hours'), { id: 'd' });
    expect(positions(added).d).toEqual({ x: 0, y: 0, w: 6, h: 3 });
  });
});

describe('updatePanel', () => {
  it('replaces the contents with another kind and keeps the id and the place', () => {
    const layout = layoutOf(panel('a', { x: 4, y: 0, w: 4, h: 2 }));
    const [updated] = updatePanel(layout, 'a', createDistributionPanelConfig('language_hours')).panels;
    expect(updated).toMatchObject({ id: 'a', kind: 'distribution', layout: { x: 4, y: 0, w: 4, h: 2 } });
    expect(updated).not.toHaveProperty('metricKeys');
  });
});

describe('removePanel', () => {
  it('pulls the panels below up into the freed space', () => {
    const layout = layoutOf(
      panel('a', { x: 0, y: 0, w: 12, h: 2 }),
      panel('b', { x: 0, y: 2, w: 4, h: 3 }),
      panel('c', { x: 4, y: 2, w: 4, h: 2 }),
    );
    const removed = removePanel(layout, 'a');
    expect(positions(removed)).toEqual({
      b: { x: 0, y: 0, w: 4, h: 3 },
      c: { x: 4, y: 0, w: 4, h: 2 },
    });
  });
});

describe('resizePanel', () => {
  it('pushes the overlapped neighbor down when a panel grows to full width', () => {
    const layout = layoutOf(panel('a', { x: 0, y: 0, w: 4, h: 2 }), panel('b', { x: 4, y: 0, w: 4, h: 2 }));
    const resized = resizePanel(layout, 'a', { width: 'full', height: 'tall' });
    expect(positions(resized)).toEqual({
      a: { x: 0, y: 0, w: 12, h: 3 },
      b: { x: 4, y: 3, w: 4, h: 2 },
    });
  });

  it('keeps a widened panel inside the grid', () => {
    const resized = resizePanel(layoutOf(panel('a', { x: 8, y: 0, w: 4, h: 2 })), 'a', { width: 'half' });
    expect(positions(resized).a).toEqual({ x: 6, y: 0, w: 6, h: 2 });
  });
});

describe('movePanel', () => {
  const row = layoutOf(
    panel('a', { x: 0, y: 0, w: 4, h: 2 }),
    panel('b', { x: 4, y: 0, w: 4, h: 2 }),
    panel('c', { x: 0, y: 2, w: 4, h: 2 }),
  );

  it('swaps places with the left and right neighbors', () => {
    expect(positions(movePanel(row, 'b', 'left'))).toMatchObject({
      a: { x: 4, y: 0 },
      b: { x: 0, y: 0 },
    });
    expect(positions(movePanel(row, 'a', 'right'))).toMatchObject({
      a: { x: 4, y: 0 },
      b: { x: 0, y: 0 },
    });
  });

  it('swaps rows with the panel above or below', () => {
    expect(positions(movePanel(row, 'c', 'up'))).toMatchObject({ c: { y: 0 }, a: { y: 2 } });
    expect(positions(movePanel(row, 'a', 'down'))).toMatchObject({ c: { y: 0 }, a: { y: 2 } });
  });

  it('slides to the grid edge without a neighbor and stays at the top or bottom', () => {
    expect(positions(movePanel(row, 'b', 'right')).b).toMatchObject({ x: 8, y: 0 });
    expect(movePanel(row, 'a', 'up')).toBe(row);
    expect(movePanel(row, 'c', 'down')).toBe(row);
  });
});

const firstKeyOf = (item: ChartPanelConfig) => (item.kind === 'line' ? item.metricKeys[0] : item.distributionKey);

describe('createDefaultLayout', () => {
  it('puts keys of one prefix together and starts each prefix on a new row', () => {
    const layout = createDefaultLayout({
      metricKeys: ['train/loss', 'eval/loss', 'lr', 'train/accuracy', 'eval/wer'],
      createId: (index) => `p${index}`,
    });
    const placed = layout.panels.map((item) => [firstKeyOf(item), item.layout.x, item.layout.y]);
    expect(placed).toEqual([
      ['lr', 0, 0],
      ['eval/loss', 0, 2],
      ['eval/wer', 4, 2],
      ['train/accuracy', 0, 4],
      ['train/loss', 4, 4],
    ]);
  });

  it('stops at the default panel limit', () => {
    const keys = Array.from({ length: MAX_DEFAULT_PANELS + 5 }, (_, index) => `m${index}`);
    expect(createDefaultLayout({ metricKeys: keys, createId: String }).panels).toHaveLength(MAX_DEFAULT_PANELS);
  });

  it('places one bar chart per distribution key before the metric panels', () => {
    const layout = createDefaultLayout({
      metricKeys: ['loss'],
      distributionKeys: ['segment_seconds', 'language_hours', 'language_hours'],
      distributionCombine: 'mean',
      createId: (index) => `p${index}`,
    });
    expect(layout.panels.map((item) => [item.kind, firstKeyOf(item), item.layout])).toEqual([
      ['distribution', 'language_hours', { x: 0, y: 0, w: 6, h: 3 }],
      ['distribution', 'segment_seconds', { x: 6, y: 0, w: 6, h: 3 }],
      ['line', 'loss', { x: 0, y: 3, w: 4, h: 2 }],
    ]);
    expect(layout.panels[0]).toMatchObject({ display: 'bars', combine: 'mean' });
  });

  it('counts distribution panels toward the default panel limit', () => {
    const distributionKeys = Array.from({ length: MAX_DEFAULT_PANELS }, (_, index) => `d${index}`);
    const layout = createDefaultLayout({ metricKeys: ['loss'], distributionKeys, createId: String });
    expect(layout.panels).toHaveLength(MAX_DEFAULT_PANELS);
    expect(layout.panels.every((item) => item.kind === 'distribution')).toBe(true);
  });
});

describe('panel helpers', () => {
  it('sets and clears one grouping for every panel', () => {
    const layout = layoutOf(panel('a', { x: 0, y: 0, w: 4, h: 2 }), panel('b', { x: 4, y: 0, w: 4, h: 2 }));
    const grouped = setPanelsGroupBy(layout, { kind: 'tag', key: 'model' });
    expect(grouped.panels.map((item) => item.groupBy)).toEqual([
      { kind: 'tag', key: 'model' },
      { kind: 'tag', key: 'model' },
    ]);
    expect(setPanelsGroupBy(grouped, undefined).panels.every((item) => !('groupBy' in item))).toBe(true);
  });

  it('groups only the distribution panels that combine their sources', () => {
    const layout = layoutOf(
      distributionPanel('per-run', { x: 0, y: 0, w: 6, h: 3 }),
      distributionPanel('mean', { x: 6, y: 0, w: 6, h: 3 }, 'mean'),
    );
    const grouped = setPanelsGroupBy(layout, { kind: 'experiment' });
    expect(grouped.panels.map((item) => item.groupBy)).toEqual([undefined, { kind: 'experiment' }]);
    expect(layoutGroupBy(grouped)).toEqual({ kind: 'experiment' });
  });

  it('lists every drawn metric key once', () => {
    const layout = layoutOf(
      panel('a', { x: 0, y: 0, w: 4, h: 2 }, ['loss', 'lr']),
      panel('b', { x: 4, y: 0, w: 4, h: 2 }, ['loss']),
    );
    expect(getPanelMetricKeys(layout)).toEqual(['loss', 'lr']);
    expect(getPanelMetricKeys(layoutOf(distributionPanel('d', { x: 0, y: 0, w: 6, h: 3 })))).toEqual([]);
  });
});
