import { describe, expect, it } from 'vitest';
import { defaultAnalysisMetricKey } from './defaultAnalysisMetric';

describe('目的を決めていない分析で最初に選ぶメトリクス', () => {
  it('学習の損失より検証の損失を選ぶ', () => {
    expect(
      defaultAnalysisMetricKey(['model.bias', 'train.accuracy', 'train.loss', 'val.accuracy', 'val.loss']),
    ).toBe('val.loss');
    expect(defaultAnalysisMetricKey(['eval/loss', 'loss'])).toBe('eval/loss');
    expect(defaultAnalysisMetricKey(['train_loss', 'validation_loss'])).toBe('validation_loss');
  });

  it('検証の損失が無ければ、名前順で最初の損失を選ぶ', () => {
    expect(defaultAnalysisMetricKey(['accuracy', 'train.loss', 'aux_loss'])).toBe('aux_loss');
  });

  it('損失が無ければ、名前順で最初の結果のメトリクスを選び、システムメトリクスは選ばない', () => {
    expect(defaultAnalysisMetricKey(['system.cpu.percent', 'wer', 'cer'])).toBe('cer');
  });

  it('システムメトリクスしか無ければその最初を選び、何も無ければnullになる', () => {
    expect(defaultAnalysisMetricKey(['system.memory.percent', 'system.cpu.percent'])).toBe('system.cpu.percent');
    expect(defaultAnalysisMetricKey([])).toBeNull();
  });

  it('valや検証を表す語は区切られた部分だけを見て、intervalのような語の一部には反応しない', () => {
    expect(defaultAnalysisMetricKey(['a_loss', 'interval_loss', 'devices.loss'])).toBe('a_loss');
  });
});
