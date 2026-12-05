// モックのAPIを相手にした、Projectの概要の画面の確認。Projectを開くと概要で始まり、実行中のRun、
// 直近24時間に失敗したRun、最近のモデルバージョンとレポートが並ぶ。失敗したRunは終了時刻で
// 絞ってAPIに求める。見出しの横のリンクは、同じものを全部並べる画面へ移る。Experimentの無い
// ProjectにはExperimentsへの案内を出す。390pxでも横にスクロールしない。英語の表示でも見出しが
// 英語で出る。MMT_SCREENSHOT_DIRにスクリーンショットを保存する。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createBrowserApi } from './browserApi.mjs';
import { waitForNoHorizontalOverflow } from './viewportOverflow.mjs';

const modulePath = process.env.MMT_PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set MMT_PLAYWRIGHT_MODULE to an installed Playwright index.mjs');
const { chromium } = await import(pathToFileURL(modulePath).href);
const base = process.env.MMT_WEB_URL ?? 'http://127.0.0.1:5182';
const outputDirectory = process.env.MMT_SCREENSHOT_DIR;
if (outputDirectory) await mkdir(outputDirectory, { recursive: true });
const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };
// 名前とエラーは実際にありそうな長さにして、表が横にはみ出さないことも確かめる。
const FAILED_RUN_NAME = 'whisper-large-v3-finetune-ja-lr3e-5-warmup500-bs32-seed1234';
const FAILED_RUN_ERROR =
  'RuntimeError: CUDA out of memory. Tried to allocate 2.50 GiB (GPU 0; 23.69 GiB total capacity; 20.11 GiB already allocated; 1.21 GiB free; 21.02 GiB reserved in total by PyTorch)';
const REPORT_TITLE = '評価のまとめ';

const browser = await chromium.launch({
  headless: true,
  ...(process.env.MMT_CHROMIUM_PATH ? { executablePath: process.env.MMT_CHROMIUM_PATH } : {}),
  args: ['--no-sandbox'],
});
const pageErrors = [];

/** 失敗したRunとレポートを1つずつ足す。モックの最初のデータには、実行中のRunとモデルバージョンがある。 */
function addFailedRunAndReport(state) {
  state.runs.push({
    ...state.runs[0],
    id: 'f0a11ed0-0000-4000-8000-000000000004',
    name: FAILED_RUN_NAME,
    status: 'failed',
    error: FAILED_RUN_ERROR,
    endedAt: new Date().toISOString(),
  });
  const reportUser = { id: state.user.id, displayName: state.user.displayName };
  state.reports.push({
    id: '4e9047aa-0000-4000-8000-000000000001',
    projectId: state.project.id,
    title: REPORT_TITLE,
    currentRevision: 2,
    createdBy: reportUser,
    createdAt: new Date().toISOString(),
    updatedBy: reportUser,
    updatedAt: new Date().toISOString(),
    archivedAt: null,
    archivedBy: null,
  });
}

/** `prepare(api.state)`でデータを整えてから、モックのProjectの`path`を開く。 */
async function openProject({ path = '', prepare = addFailedRunAndReport, viewport = DESKTOP, locale = 'ja-JP' } = {}) {
  const context = await browser.newContext({ locale, viewport });
  const api = createBrowserApi();
  api.state.loggedIn = true;
  prepare(api.state);
  await context.route((url) => url.pathname.startsWith('/api/'), api.route);
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${base}/projects/${api.state.project.id}${path}`);
  return { context, page, api };
}
const screenshot = async (page, name) => {
  if (outputDirectory) await page.screenshot({ path: `${outputDirectory}/${name}.png`, fullPage: true });
};

try {
  console.log('Browser check: a Project opens on the overview with its four lists');
  const { context, page, api } = await openProject();
  await page.waitForURL(/\/overview$/);
  await page.getByRole('heading', { level: 1, name: '概要' }).waitFor();
  const navigationLink = page.getByRole('navigation').getByRole('link', { name: '概要', exact: true });
  assert.equal(await navigationLink.first().getAttribute('aria-current'), 'page');

  const running = page.getByTestId('overview-running-runs');
  await running.getByRole('heading', { name: '実行中のRun' }).waitFor();
  await running.getByRole('link', { name: 'finetuning-test-03' }).waitFor();
  // 終わったRunは実行中の一覧に出さない。
  assert.equal(await running.getByRole('link', { name: 'training-test-01' }).count(), 0);

  const failed = page.getByTestId('overview-failed-runs');
  await failed.getByRole('heading', { name: '直近24時間に失敗したRun' }).waitFor();
  await failed.getByRole('link', { name: FAILED_RUN_NAME }).waitFor();
  await failed.getByText(FAILED_RUN_ERROR).waitFor();
  const failedSearch = api.state.calls.find(
    (call) => call.path.endsWith('/runs/search') && call.body.statuses?.includes('failed'),
  );
  assert.match(failedSearch.body.filter, /^attributes\.end_time >= \d+$/);
  assert.deepEqual(failedSearch.body.orderBy, ['attributes.end_time DESC']);

  const versions = page.getByTestId('overview-model-versions');
  await versions.getByRole('link', { name: 'UI検証モデル / v1' }).waitFor();
  const reports = page.getByTestId('overview-reports');
  await reports.getByRole('link', { name: REPORT_TITLE }).waitFor();
  await screenshot(page, '01-overview-desktop');

  console.log('Browser check: the links beside the headings open the full lists');
  await running.getByRole('link', { name: '実行中のRunをすべて見る' }).click();
  await page.waitForURL(/\/experiments\?status=running$/);
  await page.goBack();
  await page.getByTestId('overview-model-versions').getByRole('link', { name: 'UI検証モデル / v1' }).click();
  await page.waitForURL(/\/models\/[^/]+\/versions\/[^/]+$/);
  await context.close();

  console.log('Browser check: a Project without Experiments points to Experiments');
  const empty = await openProject({
    prepare: (state) => {
      state.experiments = [];
      state.runs = [];
      state.models = [];
      state.modelVersions = [];
    },
  });
  const notice = empty.page.getByTestId('overview-no-experiments');
  await notice.getByText(/^まだ実験がありません。/).waitFor();
  await empty.page.getByText('実行中のRunはありません').waitFor();
  await empty.page.getByText('モデルバージョンはまだ登録されていません').waitFor();
  await empty.page.getByText('レポートはまだありません').waitFor();
  await screenshot(empty.page, '02-overview-empty');
  await notice.getByRole('link', { name: 'Experimentsを開く' }).click();
  await empty.page.waitForURL(/\/experiments$/);
  await empty.page.getByRole('button', { name: '最初の実験を作成' }).waitFor();
  await empty.context.close();

  console.log('Browser check: the overview fits a phone');
  const phone = await openProject({ viewport: PHONE });
  await phone.page.getByTestId('overview-reports').getByRole('link', { name: REPORT_TITLE }).waitFor();
  await waitForNoHorizontalOverflow(phone.page, 'the overview scrolls sideways at 390px');
  await screenshot(phone.page, '03-overview-phone');
  await phone.context.close();

  console.log('Browser check: the overview is in English for an English browser');
  const english = await openProject({ locale: 'en-US' });
  await english.page.getByRole('heading', { level: 1, name: 'Overview' }).waitFor();
  await english.page.getByRole('heading', { name: 'Runs that failed in the last 24 hours' }).waitFor();
  await english.page.getByRole('link', { name: 'See all failed runs' }).waitFor();
  await screenshot(english.page, '04-overview-english');
  await english.context.close();

  assert.deepEqual(pageErrors, []);
  console.log('overview browser check: ok');
} finally {
  await browser.close();
}
