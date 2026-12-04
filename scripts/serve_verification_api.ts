import { serve } from '@hono/node-server';
import { createHarness } from '../apps/api/test/harness.js';

// migrationをまだレビューしているあいだは、初期のSDKの検査をpreview環境のDBから切り離す。
const DEFAULT_VERIFICATION_PORT = 4184;
const verificationPort = Number(process.env.MMT_VERIFY_API_PORT ?? DEFAULT_VERIFICATION_PORT);
const harness = await createHarness();
// 再開できるアップロードの完了はfinalizerを待つ。finalizerは、通常はサーバーがバックグラウンドで動かす。
harness.artifactUploadFinalizer.start();
// Sweepの早期終了（hyperband）はこのスケジューラで動く。Sweepを使う検査だけが有効にする。
const runsSweepScheduler = process.env.MMT_VERIFY_SWEEP_SCHEDULER === 'true';
if (runsSweepScheduler) harness.sweepScheduler.start();
const server = serve({ hostname: '127.0.0.1', port: verificationPort, fetch: harness.app.fetch });
console.log(`verification API listening on 127.0.0.1:${verificationPort}`);

let isClosing = false;
async function shutdown(): Promise<void> {
  if (isClosing) return;
  isClosing = true;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await harness.artifactUploadFinalizer.stop();
  if (runsSweepScheduler) await harness.sweepScheduler.stop();
  await harness.close();
}
process.once('SIGINT', () => {
  void shutdown();
});
process.once('SIGTERM', () => {
  void shutdown();
});
