import { describe, expect, it } from 'vitest';
import type { ChartPanelConfig, ChartPanelLayout } from '@mmt/contracts';
import { createDistributionPanelConfig, createLinePanelConfig, emptyChartPanelLayout } from './chartPanelLayout';
import { parseChartPanelLayout } from './chartPanelLayoutParsing';

const linePanel = (id: string, layout: ChartPanelConfig['layout'], keys = [id]): ChartPanelConfig => ({
  ...createLinePanelConfig(keys),
  id,
  layout,
});
const distributionPanel: ChartPanelConfig = {
  ...createDistributionPanelConfig('language_hours', 'mean'),
  id: 'd',
  groupBy: { kind: 'tag', key: 'dataset' },
  layout: { x: 4, y: 0, w: 6, h: 3 },
};
const layoutOf = (...panels: unknown[]): ChartPanelLayout =>
  ({ ...emptyChartPanelLayout(), panels }) as ChartPanelLayout;
const positions = (layout: ChartPanelLayout) =>
  Object.fromEntries(layout.panels.map((item) => [item.id, item.layout]));

describe('parseChartPanelLayout', () => {
  const line = linePanel('a', { x: 0, y: 0, w: 4, h: 2 }, ['loss', 'accuracy']);
  const valid = layoutOf(line, distributionPanel);

  it('accepts line and distribution panels after a JSON round trip', () => {
    expect(parseChartPanelLayout(JSON.parse(JSON.stringify(valid)))).toEqual(valid);
  });

  it.each([
    ['another version', { ...valid, version: 2 }],
    ['a panel without a kind', layoutOf({ ...line, kind: undefined })],
    ['a panel of an unknown kind', layoutOf({ ...line, kind: 'scatter' })],
    ['a panel without metric keys', layoutOf({ ...line, metricKeys: [] })],
    ['more than ten metric keys', layoutOf({ ...line, metricKeys: Array.from({ length: 11 }, String) })],
    ['a panel outside the grid', layoutOf(linePanel('a', { x: 10, y: 0, w: 4, h: 2 }))],
    ['a metric x axis without a key', layoutOf({ ...line, xAxis: { kind: 'metric' } })],
    ['smoothing above 1', layoutOf({ ...line, smoothing: { kind: 'ema', weight: 2 } })],
    ['a tag grouping without a key', layoutOf({ ...line, groupBy: { kind: 'tag' } })],
    ['duplicate panel ids', layoutOf(line, { ...line, layout: { x: 4, y: 0, w: 4, h: 2 } })],
    ['a distribution panel without a key', layoutOf({ ...distributionPanel, distributionKey: '' })],
    ['a distribution key longer than the limit', layoutOf({ ...distributionPanel, distributionKey: 'k'.repeat(251) })],
    ['an unknown display', layoutOf({ ...distributionPanel, display: 'pie' })],
    ['a metric x axis on a distribution panel', layoutOf({ ...distributionPanel, xAxis: 'metric' })],
    ['zero categories', layoutOf({ ...distributionPanel, maxCategories: 0 })],
    ['more categories than the limit', layoutOf({ ...distributionPanel, maxCategories: 101 })],
    ['grouping of per-run bars', layoutOf({ ...distributionPanel, combine: 'none' })],
    ['a string', 'not a layout'],
    ['null', null],
  ])('rejects %s', (_name, value) => {
    expect(parseChartPanelLayout(value)).toBeNull();
  });

  it('settles overlapping panels of a hand-edited layout', () => {
    const parsed = parseChartPanelLayout(
      layoutOf(linePanel('a', { x: 0, y: 0, w: 6, h: 2 }), linePanel('b', { x: 4, y: 0, w: 6, h: 2 })),
    );
    expect(positions(parsed!).b).toEqual({ x: 4, y: 2, w: 6, h: 2 });
  });
});
