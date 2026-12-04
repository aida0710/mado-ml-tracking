import { describe, expect, it } from 'vitest';
import { artifactPathLabel } from './artifactPathLabel';

const datasetId = '41a330b3-b2a1-4127-91b0-09e8403cfa9a';
const datasets = new Map([[datasetId, { name: '合成母音コーパス' }]]);

describe('Artifactsの保存パスの表示', () => {
  it('データセットのファイルはidの代わりにデータセットの名前を出す', () => {
    expect(artifactPathLabel(`datasets/${datasetId}/vowel-a.wav`, datasets)).toBe('合成母音コーパス/vowel-a.wav');
  });

  it('フォルダのアップロードの開始時刻のフォルダは省く', () => {
    expect(artifactPathLabel(`datasets/${datasetId}/2026-10-08T14-19-08-955Z/train/a.wav`, datasets)).toBe(
      '合成母音コーパス/train/a.wav',
    );
  });

  it('名前の分からないデータセットとほかのパスはそのまま出す', () => {
    expect(artifactPathLabel('datasets/unknown/vowel-a.wav', datasets)).toBe('datasets/unknown/vowel-a.wav');
    expect(artifactPathLabel('data/vowel-a.wav', datasets)).toBe('data/vowel-a.wav');
  });
});
