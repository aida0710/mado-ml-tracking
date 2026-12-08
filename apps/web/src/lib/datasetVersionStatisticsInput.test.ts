import { describe, expect, it } from 'vitest';
import {
  datasetVersionStatisticsFieldValues,
  datasetVersionStatisticsUpdate,
} from './datasetVersionStatisticsInput';

describe('datasetVersionStatisticsFieldValues', () => {
  it('分からない数は空欄にし、長さは時間にする', () => {
    expect(datasetVersionStatisticsFieldValues({ fileCount: null, totalSize: 2048, durationSeconds: 5400 })).toEqual({
      fileCount: '',
      totalSize: '2048',
      durationHours: '1.5',
    });
  });
});

describe('datasetVersionStatisticsUpdate', () => {
  const initial = datasetVersionStatisticsFieldValues({ fileCount: 10, totalSize: 2048, durationSeconds: 1 });

  it('書き換えた欄だけを送り、触っていない欄は送らない', () => {
    expect(datasetVersionStatisticsUpdate({ ...initial }, initial)).toEqual({});
    expect(datasetVersionStatisticsUpdate({ ...initial, fileCount: '12' }, initial)).toEqual({ fileCount: 12 });
  });

  it('空欄にした数はnull（分からない）にする', () => {
    expect(datasetVersionStatisticsUpdate({ ...initial, totalSize: ' ' }, initial)).toEqual({ totalSize: null });
  });

  it('時間で入れた長さを秒にし、浮動小数の端数を落とす', () => {
    expect(datasetVersionStatisticsUpdate({ ...initial, durationHours: '1.1' }, initial)).toEqual({
      durationSeconds: 3960,
    });
  });

  it('欄の無い項目（Artifactのバージョンのファイル数）は送らない', () => {
    expect(datasetVersionStatisticsUpdate({ durationHours: '2' }, initial)).toEqual({ durationSeconds: 7200 });
  });

  it('負の数と数でない値は断る', () => {
    expect(() => datasetVersionStatisticsUpdate({ ...initial, fileCount: '-1' }, initial)).toThrow(
      '0以上の数を入力してください',
    );
    expect(() => datasetVersionStatisticsUpdate({ ...initial, durationHours: 'abc' }, initial)).toThrow(
      '0以上の数を入力してください',
    );
  });
});
