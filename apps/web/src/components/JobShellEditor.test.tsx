import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { JobShellEditor } from './JobShellEditor';

describe('job shellの編集欄', () => {
  it('必須の欄には、ほかの欄と同じ読み上げない必須の印を付ける', () => {
    const html = renderToStaticMarkup(<JobShellEditor value="" onChange={() => undefined} required />);
    expect(html).toContain('<span class="required" aria-hidden="true"> *</span></label>');
    expect(html).toMatch(/<textarea[^>]*required=""/);
  });

  it('必須でなければ印を付けない', () => {
    expect(renderToStaticMarkup(<JobShellEditor value="" onChange={() => undefined} />)).not.toContain(
      'class="required"',
    );
  });
});
