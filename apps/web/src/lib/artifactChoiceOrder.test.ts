import { describe, expect, it } from 'vitest';
import type { Artifact } from '@mmt/contracts';
import { arrangeArtifactChoices } from './artifactChoiceOrder';
import { isLikelyModelWeights } from './modelWeightArtifacts';
import { sifArtifact } from '../../tests/fixtures/execution';

const artifact = (path: string, mimeType = 'application/octet-stream'): Artifact => ({
  ...sifArtifact,
  id: path,
  path,
  mimeType,
});

describe('Artifactを1つ選ぶ欄の並び', () => {
  const newestFirst = [
    artifact('data/vowel-u.wav', 'audio/wav'),
    artifact('checkpoints/step-2.pt'),
    artifact('data/vowel-o.wav', 'audio/wav'),
    artifact('checkpoints/step-1.pt'),
  ];
  const preference = { isPreferred: isLikelyModelWeights };

  it('重みらしいものを先に並べ、それぞれの中では新しい順を保つ', () => {
    expect(arrangeArtifactChoices(newestFirst, preference, false).map((item) => item.path)).toEqual([
      'checkpoints/step-2.pt',
      'checkpoints/step-1.pt',
      'data/vowel-u.wav',
      'data/vowel-o.wav',
    ]);
  });

  it('検索するまで重みらしいものだけを出す指定では、検索していない間はデータを並べない', () => {
    const onlyWeights = { ...preference, onlyPreferredUntilSearch: { emptyMessage: 'none' } };
    expect(arrangeArtifactChoices(newestFirst, onlyWeights, false).map((item) => item.path)).toEqual([
      'checkpoints/step-2.pt',
      'checkpoints/step-1.pt',
    ]);
    expect(arrangeArtifactChoices(newestFirst, onlyWeights, true)).toHaveLength(4);
  });
});
