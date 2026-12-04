import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SaveViewDialog } from './SaveViewDialog';

describe('ビューを保存するダイアログ', () => {
  it('ビューの名前は必須の欄として、読み上げない印と入力のrequiredを付ける', () => {
    const html = renderToStaticMarkup(
      <SaveViewDialog
        title="名前を付けて保存"
        initialName=""
        initialVisibility="private"
        visibilityChoices={['private']}
        onSubmit={async () => undefined}
        onSaved={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(html).toContain('ビューの名前<span class="required" aria-hidden="true"> *</span></label>');
    expect(html).toMatch(/<input[^>]*required=""/);
  });
});
