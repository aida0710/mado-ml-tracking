import { describe, expect, it } from 'vitest';
import {
  LINEAGE_FIT_MAX_ZOOM,
  LINEAGE_READABLE_ZOOM,
  initialLineageViewport,
} from './lineageInitialViewport';

const canvas = { width: 960, height: 640 };

describe('Lineageを開いた直後の表示', () => {
  it('小さな図は大きくしすぎずに枠の真ん中に置く', () => {
    const viewport = initialLineageViewport({ canvas, content: { width: 300, height: 100 }, startPoint: null });
    expect(viewport.zoom).toBe(LINEAGE_FIT_MAX_ZOOM);
    expect(viewport.x).toBeCloseTo((canvas.width - 300 * viewport.zoom) / 2);
    expect(viewport.y).toBeCloseTo((canvas.height - 100 * viewport.zoom) / 2);
  });

  it('読める倍率で収まる図は全体を見せる', () => {
    const viewport = initialLineageViewport({ canvas, content: { width: 1000, height: 600 }, startPoint: null });
    expect(viewport.zoom).toBeGreaterThanOrEqual(LINEAGE_READABLE_ZOOM);
    expect(viewport.zoom).toBeLessThan(1);
    expect(1000 * viewport.zoom).toBeLessThanOrEqual(canvas.width);
    expect(600 * viewport.zoom).toBeLessThanOrEqual(canvas.height);
  });

  it('数百の項目の図でも読める倍率より小さくしない', () => {
    const viewport = initialLineageViewport({
      canvas,
      content: { width: 1200, height: 30_000 },
      startPoint: { x: 1100, y: 20_000 },
    });
    expect(viewport.zoom).toBe(LINEAGE_READABLE_ZOOM);
  });

  it('収まらない図は起点の項目を枠の真ん中に寄せる', () => {
    const startPoint = { x: 600, y: 15_000 };
    const viewport = initialLineageViewport({ canvas, content: { width: 1200, height: 30_000 }, startPoint });
    expect(viewport.x + startPoint.x * viewport.zoom).toBeCloseTo(canvas.width / 2);
    expect(viewport.y + startPoint.y * viewport.zoom).toBeCloseTo(canvas.height / 2);
  });

  it('起点が図の端にあるときは図の外の空白を見せない', () => {
    const content = { width: 1200, height: 30_000 };
    const viewport = initialLineageViewport({ canvas, content, startPoint: { x: 1180, y: 29_990 } });
    const right = viewport.x + content.width * viewport.zoom;
    const bottom = viewport.y + content.height * viewport.zoom;
    expect(right).toBeGreaterThanOrEqual(canvas.width - 24);
    expect(bottom).toBeGreaterThanOrEqual(canvas.height - 24);
  });

  it('起点が無い大きな図は左上から見せる', () => {
    const viewport = initialLineageViewport({ canvas, content: { width: 1200, height: 30_000 }, startPoint: null });
    expect(viewport.x).toBe(24);
    expect(viewport.y).toBe(24);
  });

  it('左の拡大・縮小のボタンの幅を空けて、その右に図を置く', () => {
    const leftInset = 55;
    const small = initialLineageViewport({ canvas, content: { width: 300, height: 100 }, startPoint: null, leftInset });
    expect(small.x).toBeCloseTo(leftInset + (canvas.width - leftInset - 300 * small.zoom) / 2);
    const large = initialLineageViewport({
      canvas,
      content: { width: 1200, height: 100 },
      startPoint: null,
      leftInset,
    });
    expect(large.x).toBe(leftInset + 24);
  });
});
