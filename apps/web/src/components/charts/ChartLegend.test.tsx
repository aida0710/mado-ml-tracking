import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartLegend, LEGEND_COLLAPSED_COUNT, type ChartLegendEntry } from './ChartLegend';
import { textTemplates } from '../../i18n/catalog';

const entries = (count: number): ChartLegendEntry[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `run-${index}`,
    label: `Run ${index}`,
    kind: 'run',
    color: '#000',
    dashPattern: null,
  }));

function renderLegend(count: number) {
  return renderToStaticMarkup(
    <ChartLegend
      lines={entries(count)}
      hiddenIds={new Set()}
      onToggle={() => {}}
      onHighlight={() => {}}
      onShowAll={() => {}}
    />,
  );
}

describe('ChartLegend', () => {
  it('系列が多いと先頭だけを並べ、残りの件数を開くボタンに出す', () => {
    const markup = renderLegend(LEGEND_COLLAPSED_COUNT + 14);
    expect(markup.match(/chart-legend-item/g)).toHaveLength(LEGEND_COLLAPSED_COUNT);
    expect(markup).toContain(textTemplates.chartLegendShowFolded(14));
  });

  it('系列が収まる数なら、開くボタンを出さない', () => {
    const markup = renderLegend(LEGEND_COLLAPSED_COUNT);
    expect(markup.match(/chart-legend-item/g)).toHaveLength(LEGEND_COLLAPSED_COUNT);
    expect(markup).not.toContain('chart-legend-fold');
  });
});
