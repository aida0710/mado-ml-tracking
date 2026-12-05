import { describe, expect, it } from 'vitest';
import { recentlyFailedRunSearch } from './projectOverview';

describe('recentlyFailedRunSearch', () => {
  it('24時間前より後に失敗で終わったRunを、終わった時刻の新しい順に求める', () => {
    const now = Date.UTC(2026, 11, 5, 9, 0, 0);
    expect(recentlyFailedRunSearch(now)).toEqual({
      statuses: ['failed'],
      filter: `attributes.end_time >= ${Date.UTC(2026, 11, 4, 9, 0, 0)}`,
      orderBy: ['attributes.end_time DESC'],
      limit: 5,
    });
  });
});
