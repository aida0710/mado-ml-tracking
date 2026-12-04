import { describe, expect, it } from 'vitest';
import { entrypointFilePath } from './entrypointFile';

const paths = ['media_logging.py', 'pkg/train.py', 'training.py', 'voice_training.py'];

describe('実行コマンドが動かすファイル', () => {
  it('コマンドの引数に出てくるファイルを選ぶ', () => {
    expect(entrypointFilePath(['python', 'voice_training.py'], paths)).toBe('voice_training.py');
    expect(entrypointFilePath(['python', './training.py', '--epochs', '3'], paths)).toBe(
      'training.py',
    );
  });

  it('python -m のモジュール名からファイルを選ぶ', () => {
    expect(entrypointFilePath(['python', '-m', 'pkg.train'], paths)).toBe('pkg/train.py');
  });

  it('コンテナの中の絶対パスは、末尾が一致するファイルを選ぶ', () => {
    expect(entrypointFilePath(['python', '/app/pkg/train.py'], paths)).toBe('pkg/train.py');
  });

  it('コマンドに出てこなければ選ばない', () => {
    expect(entrypointFilePath(['bash', 'run.sh'], paths)).toBeNull();
    expect(entrypointFilePath([], paths)).toBeNull();
  });
});
