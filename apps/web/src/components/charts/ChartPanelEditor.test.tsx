import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartPanelEditor } from './ChartPanelEditor';
import { createLinePanelConfig } from '../../lib/chartPanelLayout';
import { text } from '../../i18n/catalog';

const primaryButtonText = (html: string) =>
  html.match(/<button class="button primary"[^>]*>([^<]*)<\/button>/)?.[1];

function render(submitLabel?: string) {
  return renderToStaticMarkup(
    <ChartPanelEditor
      dialogTitle={text.addChart}
      initial={{ panel: createLinePanelConfig([]), view: { xScale: 'linear', showRaw: true } }}
      metricKeys={['train/loss']}
      {...(submitLabel ? { submitLabel } : {})}
      onSave={() => undefined}
      onClose={() => undefined}
    />,
  );
}

describe('図の設定のダイアログ', () => {
  it('新しい図を足すときは確定のボタンが［追加］になる', () => {
    expect(primaryButtonText(render(text.add))).toBe(text.add);
  });

  it('名前を渡さなければ、既にある図の設定として［保存］になる', () => {
    expect(primaryButtonText(render())).toBe(text.save);
  });
});
