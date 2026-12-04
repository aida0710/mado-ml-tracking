import type { ArtifactTree, TrainingDataStagePage } from '@mmt/contracts';
import { describe, expect, it } from 'vitest';
import { artifactFileCount, metricTabCounts, trainingDataConfigurationCount } from './runTabCounts';

describe('Runの詳細のタブの件数', () => {
  it('Metricsは学習のメトリクスと分布のkeyを足し、System metricsはシステムメトリクスだけを数える', () => {
    const latestMetrics = { 'train.loss': 0.1, 'val.loss': 0.2, 'system.cpu.percent': 30 };
    expect(metricTabCounts(latestMetrics, 2)).toEqual({ metrics: 4, systemMetrics: 1 });
  });

  it('分布のkeyが届くまでは、Metricsの件数を決めない', () => {
    expect(metricTabCounts({ 'train.loss': 0.1 }, undefined).metrics).toBeUndefined();
  });

  it('Artifactはルートの直下とディレクトリの下のファイルを足し、ディレクトリが切れていれば数えない', () => {
    const tree = {
      prefix: '',
      directories: [
        { prefix: 'checkpoints/', fileCount: 3, totalSize: 30 },
        { prefix: 'samples/', fileCount: 5, totalSize: 50 },
      ],
      directoriesTruncated: false,
      fileCount: 2,
      totalSize: 20,
    } satisfies ArtifactTree;
    expect(artifactFileCount(tree)).toBe(10);
    expect(artifactFileCount({ ...tree, directoriesTruncated: true })).toBeUndefined();
  });

  it('学習データの履歴は、開始時の構成も変更も無ければ0になる', () => {
    const empty = { initialStep: 0, initialDatasetVersionIds: [], items: [] } as TrainingDataStagePage;
    expect(trainingDataConfigurationCount(empty)).toBe(0);
    expect(trainingDataConfigurationCount({ ...empty, initialDatasetVersionIds: ['original'] })).toBe(1);
  });
});
