import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PreprocessingReportDialog } from './PreprocessingReportDialog';
import { text } from '../i18n/catalog';

const footerButtonTexts = (html: string) =>
  [...(html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? '').matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(
    (match) => match[1],
  );

describe('前処理レポートを記録するダイアログ', () => {
  it('記録せずに閉じる［キャンセル］と、記録する［保存］が並ぶ', () => {
    const html = renderToStaticMarkup(
      <PreprocessingReportDialog
        projectId="project"
        runId="run"
        report={null}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );
    expect(footerButtonTexts(html)).toEqual([text.cancel, text.save]);
  });
});
