import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LocalUserDialog } from './LocalUserDialog';
import { text } from '../../i18n/catalog';

const requiredMark = '<span class="required" aria-hidden="true"> *</span>';

describe('ローカルユーザーを作成するダイアログ', () => {
  it('ユーザー名・表示名・初回パスワードに必須の印を付け、メールアドレスには付けない', () => {
    const html = renderToStaticMarkup(<LocalUserDialog onCreated={() => undefined} onClose={() => undefined} />);
    for (const label of [text.username, text.displayName, text.initialPassword])
      expect(html).toContain(`${label}${requiredMark}`);
    expect(html).not.toContain(`${text.emailOptional}${requiredMark}`);
  });
});
