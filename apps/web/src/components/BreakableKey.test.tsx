import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BreakableKey } from './BreakableKey';

describe('折り返せるキー', () => {
  it('区切りの直後に折り返せる位置を置き、文字はそのまま出す', () => {
    const markup = renderToStaticMarkup(<BreakableKey text="evaluation.duration_match_rate" />);
    expect(markup).toBe('evaluation.<wbr/>duration_<wbr/>match_<wbr/>rate');
  });

  it('区切りの無いキーには折り返す位置を足さない', () => {
    expect(renderToStaticMarkup(<BreakableKey text="loss" />)).toBe('loss');
  });
});
