// データセットのバージョンのdigestを、選んだローカルのファイルから求める。数GBのファイルでも画面を
// 止めないよう、メインスレッドの外で切り分けて読み、読み終えたバイト数を知らせる。止めるときは
// 画面がこのworkerをterminateする。
import { sha256OfFile } from '../lib/fileSha256';

export interface DatasetFileSha256Request {
  file: File;
}
export type DatasetFileSha256Message =
  | { type: 'progress'; hashedBytes: number }
  | { type: 'done'; sha256: string }
  | { type: 'error' };

// DOMのlibは`self`をWindowとして型付けする。このファイルに要るのはworker側のpostMessageだけ。
const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<DatasetFileSha256Request>) => void) | null;
  postMessage: (message: DatasetFileSha256Message) => void;
};

workerScope.onmessage = (event) => {
  sha256OfFile(event.data.file, undefined, (hashedBytes) => workerScope.postMessage({ type: 'progress', hashedBytes }))
    .then((sha256) => workerScope.postMessage({ type: 'done', sha256 }))
    .catch(() => workerScope.postMessage({ type: 'error' }));
};
