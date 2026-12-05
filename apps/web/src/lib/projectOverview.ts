import type { RunSearchRequest } from '@mmt/contracts';

/** 概要の一覧1つに出す件数。4つの一覧を並べても、1画面で見渡せる数にする。 */
export const OVERVIEW_LIST_SIZE = 5;
/** 「最近の失敗」として出す範囲。1日1回見れば、前の日の失敗を見落とさない。 */
export const FAILED_RUN_WINDOW_HOURS = 24;

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

/** いま動いているRunを新しい順に。 */
export const RUNNING_RUN_SEARCH: RunSearchRequest = {
  statuses: ['running'],
  limit: OVERVIEW_LIST_SIZE,
};

/** `now`（ミリ秒）までのFAILED_RUN_WINDOW_HOURS時間に失敗で終わったRunを、終わった時刻の新しい順に。 */
export function recentlyFailedRunSearch(now: number): RunSearchRequest {
  const windowStart = now - FAILED_RUN_WINDOW_HOURS * MILLISECONDS_PER_HOUR;
  return {
    statuses: ['failed'],
    filter: `attributes.end_time >= ${windowStart}`,
    orderBy: ['attributes.end_time DESC'],
    limit: OVERVIEW_LIST_SIZE,
  };
}
