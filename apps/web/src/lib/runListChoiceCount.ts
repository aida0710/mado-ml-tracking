import type { RunListConditions } from './runListUrl';
import { DEFAULT_RUN_SORT } from './runListUrl';

/**
 * Runの一覧の選択欄（状態・実行種別・並び順）のうち、既定から変えたものの数。スマートフォンで
 * 選択欄を畳んだボタンに添え、開かなくても絞り込んでいるか、並べ替えているかが分かるようにする。
 */
export function changedRunListChoiceCount({
  status,
  kinds,
  sort,
}: Pick<RunListConditions, 'status' | 'kinds' | 'sort'>): number {
  return [status !== '', kinds.length > 0, sort !== DEFAULT_RUN_SORT].filter(Boolean).length;
}
