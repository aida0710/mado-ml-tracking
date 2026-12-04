import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { shownRunColumns } from './runTableColumns';

const longMetric = 'metrics.evaluation.duration_mean_abs_error_seconds';

function headerText(width: number | undefined) {
  const [column] = shownRunColumns([{ key: longMetric, width }]);
  return renderToStaticMarkup(<>{column!.label}</>).replace(/<wbr\/>/g, '');
}

describe('Runの表のメトリクスの列名', () => {
  it('幅を決めていない列では、先頭と違う末尾を残して間を省き、全体はtitleに置く', () => {
    const header = headerText(undefined);
    expect(header).toContain('>evaluation.…error_seconds<');
    expect(header).toContain('title="evaluation.duration_mean_abs_error_seconds"');
  });

  it('利用者が幅を決めた列では、名前を省かずに出す', () => {
    expect(headerText(240)).toContain('>evaluation.duration_mean_abs_error_seconds<');
  });
});
