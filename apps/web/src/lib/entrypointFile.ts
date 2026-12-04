/**
 * 実行コマンドが動かすファイルを、コードバージョンのファイルの中から探す。Codeの画面でファイルを
 * 開いたとき、名前の順の先頭ではなく、このファイルを最初に見せる。見つからなければnull。
 *   - `python voice_training.py`・`python ./src/train.py`: その相対パスのファイル
 *   - `python -m pkg.train`: `pkg/train.py`か`pkg/train/__main__.py`
 *   - `python /app/infer.py`（コンテナの中の絶対パス）: 末尾がそのパスと一致するファイル
 */
export function entrypointFilePath(
  entrypoint: readonly string[],
  paths: readonly string[],
): string | null {
  const available = new Set(paths);
  for (const [index, argument] of entrypoint.entries()) {
    if (entrypoint[index - 1] === '-m') {
      const modulePath = argument.replaceAll('.', '/');
      const moduleFile = [`${modulePath}.py`, `${modulePath}/__main__.py`].find((candidate) =>
        available.has(candidate),
      );
      if (moduleFile) return moduleFile;
      continue;
    }
    const relativePath = argument.replace(/^\.\//, '');
    if (available.has(relativePath)) return relativePath;
    if (argument.startsWith('/')) {
      const suffixMatch = paths.find((path) => argument.endsWith(`/${path}`));
      if (suffixMatch) return suffixMatch;
    }
  }
  return null;
}
