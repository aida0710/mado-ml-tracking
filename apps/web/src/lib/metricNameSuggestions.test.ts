import { describe, expect, it } from 'vitest';
import { suggestMetricNames } from './metricNameSuggestions';

const recorded = ['eval/loss', 'system.cpu.percent', 'train/loss', 'train/Accuracy'];

describe('メトリクス名の入力候補', () => {
  it('空の欄では記録済みの名前をすべて出し、候補があることを入力の前から見せる', () => {
    expect(suggestMetricNames('', recorded).items).toHaveLength(recorded.length);
  });

  it('学習・評価のメトリクスを先に、システムメトリクスを後に並べる', () => {
    expect(suggestMetricNames('', recorded).items).toEqual([
      'eval/loss',
      'train/loss',
      'train/Accuracy',
      'system.cpu.percent',
    ]);
  });

  it('入力した文字を含む名前だけを、大文字と小文字を区別せずに出す', () => {
    expect(suggestMetricNames('LOSS', recorded).items).toEqual(['eval/loss', 'train/loss']);
    expect(suggestMetricNames('accuracy', recorded).items).toEqual(['train/Accuracy']);
  });
});
