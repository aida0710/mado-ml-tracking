import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LineChartPanelFields } from './LineChartPanelFields';
import type { NewLineChartPanel } from '../../lib/chartPanelLayout';
import { text } from '../../i18n/catalog';

const panelWithoutMetrics: NewLineChartPanel = {
  kind: 'line',
  metricKeys: [],
  xAxis: { kind: 'step' },
  yScale: 'linear',
  smoothing: { kind: 'none', weight: 0 },
  showRange: true,
};

function render({ wasSubmitted }: { wasSubmitted: boolean }) {
  return renderToStaticMarkup(
    <LineChartPanelFields
      panel={panelWithoutMetrics}
      view={{ xScale: 'linear', showRaw: false }}
      metricKeys={['train.loss', 'val.loss']}
      wasSubmitted={wasSubmitted}
      onChange={() => {}}
    />,
  );
}

describe('図のメトリクスの欄', () => {
  it('開いた直後はメトリクスを選んでいなくても、選ぶよう求める文を出さない', () => {
    expect(render({ wasSubmitted: false })).not.toContain(text.chartMetricKeysRequired);
  });

  it('選ばずに保存しようとすると、選ぶよう求める文を読み上げられる形で出す', () => {
    const markup = render({ wasSubmitted: true });
    expect(markup).toContain(text.chartMetricKeysRequired);
    expect(markup).toContain('role="alert"');
  });
});
