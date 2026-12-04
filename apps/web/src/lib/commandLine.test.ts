import { describe, expect, it } from 'vitest';
import { formatCommandLine } from './commandLine';

describe('実行コマンドの書き方', () => {
  it('引数を空白でつないだ1行にする', () => {
    expect(formatCommandLine(['python', 'voice_training.py', '--epochs=3'])).toBe(
      'python voice_training.py --epochs=3',
    );
  });

  it('空白や記号を含む引数はシングルクォートで囲む', () => {
    expect(formatCommandLine(['bash', '-c', "echo 'a b'"])).toBe(`bash -c 'echo '\\''a b'\\'''`);
  });

  it('引数が無ければ空の文字列', () => {
    expect(formatCommandLine([])).toBe('');
  });
});
