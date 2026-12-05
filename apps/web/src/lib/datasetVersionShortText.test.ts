import { describe, expect, it } from 'vitest';
import { shortenDatasetDigest, shortenDatasetUri } from './datasetVersionShortText';

describe('データセットのバージョンの表のURIとdigest', () => {
  it('digestは方式と先頭・末尾の桁を残す', () => {
    expect(shortenDatasetDigest(`sha256:d99c1854${'0'.repeat(50)}a842f8`)).toBe('sha256:d99c1854…a842f8');
  });

  it('URIの中のidを縮めて、短ければそれ以上は略さない', () => {
    expect(shortenDatasetUri('mmt-artifact://runs/a422fc09-73e1-4849-954a-18d7cf4fa1c0/inference')).toBe(
      'mmt-artifact://runs/a422fc09…/inference',
    );
  });

  it('長いURIは頭とファイルの名前を残す', () => {
    const shortened = shortenDatasetUri('s3://research-bucket/corpora/speech/2026/train/shards/part-000123.tar');
    expect(shortened.startsWith('s3://research-bucket/corpora')).toBe(true);
    expect(shortened.endsWith('part-000123.tar')).toBe(true);
    expect(shortened).toContain('…');
  });

  it('短い値はそのまま出す', () => {
    expect(shortenDatasetUri('file:///data/corpus')).toBe('file:///data/corpus');
    expect(shortenDatasetDigest('sha256:abc')).toBe('sha256:abc');
  });
});
