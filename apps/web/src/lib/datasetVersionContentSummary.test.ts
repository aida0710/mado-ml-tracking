import { afterEach, describe, expect, it } from 'vitest';
import type { DatasetVersion } from '@mmt/contracts';
import { setLocale } from '../i18n/locale';
import { executionCatalog } from '../../tests/fixtures/execution';
import { datasetVersionContentSummary } from './datasetVersionContentSummary';

afterEach(() => setLocale('ja'));

const reference: DatasetVersion = executionCatalog.datasetVersions[0]!;

describe('datasetVersionContentSummary', () => {
  it('Artifactのバージョンは件数と合計サイズを並べ、長さが分かれば足す', () => {
    const artifacts = { ...reference, contentKind: 'artifacts' as const, fileCount: 3, totalSize: 2048 };
    expect(datasetVersionContentSummary(artifacts)).toBe('Artifact 3件 · 2.0 KiB');
    expect(datasetVersionContentSummary({ ...artifacts, durationSeconds: 5400 })).toBe(
      'Artifact 3件 · 2.0 KiB · 1.5 時間',
    );
  });

  it('数の分からない参照のバージョンは、種類だけを出す', () => {
    expect(datasetVersionContentSummary(reference)).toBe('参照（URI）');
  });

  it('参照のバージョンは、分かっている数だけを出し、分からない数を0にしない', () => {
    expect(datasetVersionContentSummary({ ...reference, fileCount: 1200, totalSize: 1024 ** 3 })).toBe(
      '参照（URI） · 1,200件 · 1.0 GiB',
    );
    expect(datasetVersionContentSummary({ ...reference, durationSeconds: 7200 })).toBe('参照（URI） · 2 時間');
    expect(datasetVersionContentSummary({ ...reference, totalSize: 1024 })).toBe('参照（URI） · 1.0 KiB');
  });

  it('英語の画面では英語の件数にする', () => {
    setLocale('en');
    expect(datasetVersionContentSummary({ ...reference, fileCount: 1, totalSize: 10 })).toBe(
      'Reference (URI) · 1 file · 10 B',
    );
  });
});
