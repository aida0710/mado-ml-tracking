import { describe, expect, it } from 'vitest';
import type { DatasetVersion } from '@mmt/contracts';
import {
  datasetVersionLabel,
  displayDatasetVersionName,
  qualifiedDatasetVersionLabel,
  runIdsInVersionNames,
  runNamesOf,
  storedQualifiedDatasetVersionName,
} from './datasetVersionLabel';

const version = { id: 'v1', datasetId: 'corpus', namespace: 'speech', name: 'vowels', version: '1' } as DatasetVersion;
const runId = '873a0928-6e2d-4288-9ee6-d8fcecc1e58e';

describe('datasetVersionLabel', () => {
  it('同じデータセットの親はバージョンだけ、別のデータセットの親は名前付きで表す', () => {
    expect(datasetVersionLabel(version, 'corpus')).toBe('1');
    expect(datasetVersionLabel(version, 'other')).toBe('speech/vowels / 1');
  });
});

const runNames = runNamesOf([{ id: runId, name: '登録時に推論: 1' }]);

describe('データセットのバージョンの呼び方', () => {
  it('run-<Run id>の名前はそのRunの名前で呼ぶ', () => {
    expect(displayDatasetVersionName(`run-${runId}`, runNames)).toBe('Run「登録時に推論: 1」');
  });

  it('Runの名前が分からなければidを先頭の区切りまでに縮める', () => {
    expect(displayDatasetVersionName(`run-${runId}`)).toBe('run-873a0928…');
  });

  it('ほかの名前はそのまま出す', () => {
    expect(displayDatasetVersionName('v2', runNames)).toBe('v2');
    expect(displayDatasetVersionName('run-final', runNames)).toBe('run-final');
  });

  it('選択欄ではデータセットの名前の後にRunの名前を出す', () => {
    expect(
      qualifiedDatasetVersionLabel({ namespace: 'voice', name: '推論出力の音声', version: `run-${runId}` }, runNames),
    ).toBe('voice/推論出力の音声 / Run「登録時に推論: 1」');
  });

  it('保存したままの名前は、選択欄と同じ形でrun-<Run id>を縮めずに残す', () => {
    const stored = storedQualifiedDatasetVersionName({ namespace: 'voice', name: '推論出力の音声', version: `run-${runId}` });
    expect(stored).toBe(`voice/推論出力の音声 / run-${runId}`);
    expect(displayDatasetVersionName(stored, runNames)).toBe('voice/推論出力の音声 / Run「登録時に推論: 1」');
  });

  it('文の中のrun-<Run id>からもRunのidを拾う', () => {
    expect(runIdsInVersionNames([`推論出力の音声 run-${runId}`, 'v1', `run-${runId.toUpperCase()}`])).toEqual([runId]);
  });
});
