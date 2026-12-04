// ファイル全体のSHA-256。ディスク上のファイルがArtifactに保存したものと同じかを見分けるのに使う。
import { canDigest, sha256Hex } from './blobDigest';
import { createSha256 } from './sha256';

const MIB = 1024 * 1024;
/**
 * Web Cryptoは1つのbufferしかハッシュできないので、ファイル全体をメモリに読み込む。これを超える
 * ファイルは代わりに切り分けて読む。同梱のハッシュは遅いが、メモリの使用量は一定に保てる。
 */
const WHOLE_FILE_DIGEST_MAX_BYTES = 256 * MIB;
// アップロードのpartと同じ大きさ。同梱のハッシュでは、1切れでページが約0.15秒止まる。
const FILE_SLICE_BYTES = 16 * MIB;

/**
 * Artifactのsha256と同じ小文字の16進数。読み込みの合間に、1切れごとにページへ処理を譲る。
 * `onProgress`には、読み終えたバイト数を切れごと（ファイル全体を一度に読んだときは最後に1回）渡す。
 */
export async function sha256OfFile(
  file: Blob,
  signal?: AbortSignal,
  onProgress?: (hashedBytes: number) => void,
): Promise<string> {
  if (canDigest() && file.size <= WHOLE_FILE_DIGEST_MAX_BYTES) {
    const digest = await sha256Hex(await file.arrayBuffer());
    onProgress?.(file.size);
    return digest;
  }
  const hasher = createSha256();
  for (let start = 0; start < file.size; start += FILE_SLICE_BYTES) {
    signal?.throwIfAborted();
    const end = Math.min(start + FILE_SLICE_BYTES, file.size);
    hasher.update(new Uint8Array(await file.slice(start, end).arrayBuffer()));
    onProgress?.(end);
  }
  return hasher.digestHex();
}
