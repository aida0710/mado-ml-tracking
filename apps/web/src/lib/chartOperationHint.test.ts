import { describe, expect, it } from 'vitest';
import { chartOperationHintFor } from './chartOperationHint';

describe('図に重ねる操作の説明', () => {
  it('フォーカスもポインタも無ければ何も出さない', () => {
    expect(chartOperationHintFor({ isFocused: false, isHovered: false, isZoomed: false })).toBeNull();
  });

  it('ポインタが図の上にあれば、ドラッグで拡大できることを出す', () => {
    expect(chartOperationHintFor({ isFocused: false, isHovered: true, isZoomed: false })).toBe('zoom');
  });

  it('ズームしている間は、ポインタがあってもドラッグの説明を出さない', () => {
    expect(chartOperationHintFor({ isFocused: false, isHovered: true, isZoomed: true })).toBeNull();
  });

  it('キーボードのフォーカスがあれば、ポインタがあってもキーの説明を出す', () => {
    expect(chartOperationHintFor({ isFocused: true, isHovered: true, isZoomed: false })).toBe('keyboard');
    expect(chartOperationHintFor({ isFocused: true, isHovered: false, isZoomed: true })).toBe('keyboard');
  });
});
