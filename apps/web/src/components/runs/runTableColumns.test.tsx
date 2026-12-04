import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { shownRunColumns } from './runTableColumns';

const longMetric = 'metrics.evaluation.duration_mean_abs_error_seconds';

function headerLines(width: number | undefined) {
  const [column] = shownRunColumns([{ key: longMetric, width }]);
  const markup = renderToStaticMarkup(<>{column!.label}</>);
  return [...markup.matchAll(/<span class="run-column-name-line">([^<]*)<\/span>/g)].map((match) => match[1]);
}

describe('Runの表のメトリクスの列名', () => {
  it('幅を決めていない列では、先頭と違う末尾を2行に残して間を省き、全体はtitleに置く', () => {
    expect(headerLines(undefined)).toEqual(['evaluation.…', 'error_seconds']);
    const [column] = shownRunColumns([{ key: longMetric }]);
    expect(renderToStaticMarkup(<>{column!.label}</>)).toContain(
      'title="evaluation.duration_mean_abs_error_seconds"',
    );
  });

  it('利用者が狭い幅に決めた列でも、違う末尾を残す', () => {
    const lines = headerLines(120);
    expect(lines).toHaveLength(2);
    expect(lines.at(-1)).toMatch(/seconds$/);
  });

  it('利用者が十分な幅に決めた列では、名前を省かずに出す', () => {
    expect(headerLines(240).join('')).toBe('evaluation.duration_mean_abs_error_seconds');
  });
});
