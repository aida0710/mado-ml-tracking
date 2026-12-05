import { describe, expect, it } from 'vitest';
import type { Artifact } from '@mmt/contracts';
import { isLikelyModelWeights } from './modelWeightArtifacts';
import { sifArtifact } from '../../tests/fixtures/execution';

const artifact = (path: string, mimeType = 'application/octet-stream'): Artifact => ({
  ...sifArtifact,
  id: path,
  path,
  mimeType,
});

describe('モデルの重みらしいArtifact', () => {
  it.each([
    'checkpoints/step-1000/model.safetensors',
    'outputs/final.pt',
    'model.onnx',
    'weights/linear.json',
  ])('%s は重みらしいとみなす', (path) => {
    expect(isLikelyModelWeights(artifact(path))).toBe(true);
  });

  it('データの音声や、checkpointのフォルダにある評価の音声・ログは重みとみなさない', () => {
    expect(isLikelyModelWeights(artifact('data/vowel-a.wav', 'audio/wav'))).toBe(false);
    expect(isLikelyModelWeights(artifact('checkpoints/sample.wav', 'audio/wav'))).toBe(false);
    expect(isLikelyModelWeights(artifact('checkpoints/train.log', 'text/plain'))).toBe(false);
  });
});
