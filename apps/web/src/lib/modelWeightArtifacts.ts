import type { Artifact } from '@mmt/contracts';

// 学習のコードが重みを保存するときによく使う形式（PyTorch・safetensors・ONNX・Keras・GGUF・
// TensorFlow Lite・scikit-learnのpickleなど）の拡張子。
const MODEL_WEIGHT_EXTENSIONS = [
  '.pt',
  '.pth',
  '.ckpt',
  '.safetensors',
  '.bin',
  '.onnx',
  '.h5',
  '.keras',
  '.gguf',
  '.tflite',
  '.pkl',
  '.joblib',
  '.msgpack',
];
// 重みを置くフォルダやファイルの名前によく入る語（checkpoints/step-100/、model.json など）。
const MODEL_WEIGHT_PATH_WORD = /(^|[/_.-])(checkpoints?|models?|weights?)([/_.-]|$)/;
// 音声・画像・動画・テキストは、パスにmodelなどの語があっても重みではない（評価のサンプルなど）。
const MEDIA_TYPE_PREFIXES = ['audio/', 'image/', 'video/', 'text/'];

/**
 * モデルの重みらしいArtifactか。ArtifactにはAPIの種類が無いので、拡張子とパスの語から推し量る。
 * 一覧の並びと絞り込みに使うだけで、選べるかどうかは決めない。
 */
export function isLikelyModelWeights(artifact: Pick<Artifact, 'path' | 'mimeType'>): boolean {
  const mimeType = artifact.mimeType.toLowerCase();
  if (MEDIA_TYPE_PREFIXES.some((prefix) => mimeType.startsWith(prefix))) return false;
  const path = artifact.path.toLowerCase();
  return (
    MODEL_WEIGHT_EXTENSIONS.some((extension) => path.endsWith(extension)) ||
    MODEL_WEIGHT_PATH_WORD.test(path)
  );
}
