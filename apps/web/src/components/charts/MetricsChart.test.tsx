import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MetricsChart } from './MetricsChart';
import type { MetricsChartSeries } from './chartProps';
import { text } from '../../i18n/catalog';

// 配色はdocumentのテーマを読む。サーバーでの描画にはdocumentが無いので、明るいテーマに決める。
vi.mock('@mado/design-system/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mado/design-system/react')>()),
  useDocumentTheme: () => 'light',
}));

const series = (values: readonly number[]): MetricsChartSeries => ({
  id: 'run-1',
  label: '学習 1回目',
  kind: 'run',
  points: values.map((value, index) => ({ x: index, value })),
});

function renderChart(values: readonly number[], yScale: 'linear' | 'log' = 'linear') {
  return renderToStaticMarkup(
    <MetricsChart
      series={[series(values)]}
      xAxis={{ kind: 'step' }}
      yScale={yScale}
      smoothing={{ kind: 'none', weight: 0 }}
      showRange={false}
      showRaw={false}
    />,
  );
}

describe('メトリクスの図の下の行', () => {
  it('注記もズームも無ければ行ごと出さず、図の下を空けない', () => {
    const html = renderChart([0.9, 0.5, 0.2]);
    expect(html).not.toContain('metrics-chart-footer');
    // 操作の説明は、フォーカスかポインタがあるまで出さない。
    expect(html).not.toContain('chart-operation-hint');
    expect(html).not.toContain(text.chartZoomHint);
  });

  it('対数の軸で0以下の値を除いたら、その数を図の下に出す', () => {
    const html = renderChart([0.9, 0, 0.2], 'log');
    expect(html).toContain('<div class="metrics-chart-footer"><span class="chart-note">');
  });
});
