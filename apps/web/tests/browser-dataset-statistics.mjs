// ブラウザでの確認。ファイルの一覧を持たない参照のバージョンに、ファイル数・合計サイズ・長さを記録すると、
// 一覧の「本体」の列と詳細に出る。分からない数は「0 B」ではなく出さない（詳細では「—」）。
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createBrowserApi } from './browserApi.mjs';

const modulePath = process.env.MMT_PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set MMT_PLAYWRIGHT_MODULE to an installed Playwright index.mjs');
const { chromium } = await import(pathToFileURL(modulePath).href);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.MMT_CHROMIUM_PATH ? { executablePath: process.env.MMT_CHROMIUM_PATH } : {}),
  args: ['--no-sandbox'],
});
const base = process.env.MMT_WEB_URL ?? 'http://127.0.0.1:5182';
const screenshotDirectory = process.env.MMT_SCREENSHOT_DIR;

try {
  const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1440, height: 900 } });
  const api = createBrowserApi();
  api.state.loggedIn = true;
  await context.route((url) => url.pathname.startsWith('/api/'), api.route);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const screenshot = async (name) => {
    if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/${name}.png`, fullPage: true });
  };
  const dataset = api.state.datasets[0];
  const version = api.state.datasetVersions[0];
  await page.goto(`${base}/projects/${api.state.project.id}/datasets?id=${dataset.id}&version=${version.id}`);

  const versionRow = page.getByRole('row', { name: /v1/ });
  await versionRow.getByText('参照（URI）', { exact: true }).waitFor();
  assert.equal(await versionRow.getByText(/ B$/).count(), 0, '分からない合計サイズを「0 B」と出さない');
  const details = page.locator('dl').filter({ hasText: '長さの合計' });
  await details.waitFor();

  await page.getByRole('button', { name: 'ファイル数・サイズ・長さを編集', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'ファイル数・サイズ・長さを編集' });
  await dialog.getByRole('spinbutton', { name: 'ファイル数' }).fill('1200');
  await dialog.getByRole('spinbutton', { name: '長さの合計（時間）' }).fill('12.5');
  await screenshot('01-dataset-statistics-dialog');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });

  // 書き換えた欄だけを送り、時間は秒にする。
  assert.deepEqual(version.fileCount, 1200);
  assert.deepEqual(version.durationSeconds, 45000);
  assert.equal(version.totalSize, null);
  await versionRow.getByText('参照（URI） · 1,200件 · 12.5 時間', { exact: true }).waitFor();
  await details.getByText('12.5 時間', { exact: true }).waitFor();
  await details.getByText('1,200件', { exact: true }).waitFor();
  await page.getByText('このバージョンはURIで登録した参照で、ファイル一覧を持ちません。').waitFor();
  await screenshot('02-dataset-statistics-recorded');
  assert.equal(await page.getByRole('alert').count(), 0, '一覧の読み込みに失敗しない');

  assert.deepEqual(pageErrors, []);
  await context.close();
  console.log('Dataset statistics: recorded counts and duration are shown, and unknown values are not shown as 0');
} finally {
  await browser.close();
}
