import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DatasetFileSha256Message } from '../workers/datasetFileSha256.worker';

export type DatasetFileSha256State =
  | { status: 'idle' }
  | { status: 'hashing'; fileName: string; totalBytes: number; hashedBytes: number }
  | { status: 'done'; fileName: string }
  | { status: 'failed'; fileName: string };

/**
 * 選んだローカルのファイルのSHA-256を、workerで求める（datasetFileSha256.worker.ts）。求まったら
 * `onDigest`に小文字の16進数を渡す。別のファイルを選ぶ・取り消す・画面を閉じると、読みかけの
 * workerを止める。
 */
export function useDatasetFileSha256(onDigest: (sha256: string) => void) {
  const [state, setState] = useState<DatasetFileSha256State>({ status: 'idle' });
  const workerRef = useRef<Worker | null>(null);
  // workerの知らせは後から届くので、そのときの最新の受け取り手に渡す。
  const onDigestRef = useRef(onDigest);
  useLayoutEffect(() => {
    onDigestRef.current = onDigest;
  });
  useEffect(() => () => workerRef.current?.terminate(), []);

  function stopWorker() {
    workerRef.current?.terminate();
    workerRef.current = null;
  }

  function start(file: File) {
    stopWorker();
    const worker = new Worker(new URL('../workers/datasetFileSha256.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;
    setState({ status: 'hashing', fileName: file.name, totalBytes: file.size, hashedBytes: 0 });
    worker.onmessage = (event: MessageEvent<DatasetFileSha256Message>) => {
      const message = event.data;
      if (message.type === 'progress') {
        setState((previous) =>
          previous.status === 'hashing' ? { ...previous, hashedBytes: message.hashedBytes } : previous,
        );
        return;
      }
      stopWorker();
      if (message.type === 'error') {
        setState({ status: 'failed', fileName: file.name });
        return;
      }
      setState({ status: 'done', fileName: file.name });
      onDigestRef.current(message.sha256);
    };
    worker.onerror = () => {
      stopWorker();
      setState({ status: 'failed', fileName: file.name });
    };
    worker.postMessage({ file });
  }

  function cancel() {
    stopWorker();
    setState({ status: 'idle' });
  }

  return { state, start, cancel };
}
