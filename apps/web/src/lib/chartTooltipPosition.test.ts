import { describe, expect, it } from 'vitest';
import { TOOLTIP_OFFSET_PIXELS, tooltipPositionAt } from './chartTooltipPosition';

describe('ツールチップの位置', () => {
  it('図の左半分では点の右下に、右半分では点の左下に置く', () => {
    expect(tooltipPositionAt({ pixelX: 100, pixelY: 50, chartWidth: 400 })).toEqual({
      left: 100 + TOOLTIP_OFFSET_PIXELS,
      top: 50 + TOOLTIP_OFFSET_PIXELS,
      alignRight: false,
    });
    expect(tooltipPositionAt({ pixelX: 300, pixelY: 50, chartWidth: 400 })).toEqual({
      left: 300 - TOOLTIP_OFFSET_PIXELS,
      top: 50 + TOOLTIP_OFFSET_PIXELS,
      alignRight: true,
    });
  });
});
