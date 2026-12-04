// Python SDKから記録するための案内を、モックのAPIで確かめる。Projectの設定画面では
// ProjectのIDを、Experimentsの画面では選んだExperimentのIDも載せる（見出しのコピーボタン、
// MMT_EXPERIMENT_ID）。コピーボタンはクリップボードへ値を正確に入れる。設定画面の案内は
// tokenの発行を「自分のAPI token」の欄へ任せて設定例を畳み、Experimentsの案内のtokenの
// ダイアログは記録用のscopeを選んだ状態で開き、viewerにはそのボタンが出ない。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createBrowserApi } from './browserApi.mjs';

const modulePath = process.env.MMT_PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set MMT_PLAYWRIGHT_MODULE to an installed Playwright index.mjs');
const { chromium } = await import(pathToFileURL(modulePath).href);
const base = process.env.MMT_WEB_URL ?? 'http://127.0.0.1:5182';
const outputDirectory = process.env.MMT_SCREENSHOT_DIR;
if (outputDirectory) await mkdir(outputDirectory, { recursive: true });
const RECORDING_SCOPES = ['artifacts:write', 'read', 'registry:write', 'runs:write'];

const browser = await chromium.launch({
  headless: true,
  ...(process.env.MMT_CHROMIUM_PATH ? { executablePath: process.env.MMT_CHROMIUM_PATH } : {}),
  args: ['--no-sandbox'],
});

async function openPage(role, path) {
  const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1440, height: 960 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const api = createBrowserApi();
  api.state.loggedIn = true;
  api.state.project.role = role;
  // 設定画面はメンバーの行の`groups`を読む。このセッションのroleで、`groups`付きの行を返す
  // （共有のモックも今は同じ形で返す）。
  const membersPath = `/api/projects/${api.state.project.id}/members`;
  await context.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const request = route.request();
      if (new URL(request.url()).pathname === membersPath && request.method() === 'GET')
        return route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            items: [{ user: api.state.user, role, directRole: role, groups: [] }],
          }),
        });
      return api.route(route);
    },
  );
  const page = await context.newPage();
  await page.goto(`${base}/projects/${api.state.project.id}${path(api)}`);
  return { context, page, api };
}

const guideOf = async (page) => {
  const guide = page.locator('section.recording-connection');
  await guide.getByRole('heading', { name: 'SDKから接続' }).waitFor();
  return guide;
};
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());
async function copySnippet(page, scope, label) {
  await scope.locator('.code-snippet', { hasText: label }).getByRole('button', { name: 'コピー' }).click();
  return clipboard(page);
}
async function copyValueOf(page, scope, name) {
  await scope.locator('.connection-values > div', { hasText: name }).getByRole('button').click();
  return clipboard(page);
}

try {
  // Projectの設定: ProjectのIDと、SDKのインストール・環境変数・Pythonの例。
  const { context, page, api } = await openPage('admin', () => '/settings');
  const projectId = api.state.project.id;
  const guide = await guideOf(page);
  assert.equal(await copyValueOf(page, guide, 'プロジェクトID'), projectId);
  assert.equal(await guide.locator('.connection-values > div', { hasText: '実験ID' }).count(), 0);
  // tokenを発行する所は「自分のAPI token」の欄の1つだけ。案内からはそこへのリンクを出す。
  assert.equal(await guide.getByRole('button', { name: 'このProject用のAPI tokenを発行' }).count(), 0);
  assert.equal(
    await guide.getByRole('link', { name: '自分のAPI token', exact: true }).getAttribute('href'),
    '#settings-tokens',
  );
  // 設定例は畳んである。開くとコピーできる。
  const examples = guide.locator('details.recording-connection-examples');
  assert.equal(await examples.evaluate((element) => element.open), false);
  await examples.getByText('設定例（インストール・環境変数・Python）', { exact: true }).click();
  const sdkEnvironment = await copySnippet(page, guide, '環境変数');
  assert.match(sdkEnvironment, new RegExp(`^export MMT_API_URL=${base}\n`));
  assert.match(sdkEnvironment, new RegExp(`export MMT_PROJECT_ID=${projectId}\n`));
  assert.doesNotMatch(sdkEnvironment, /MMT_EXPERIMENT_ID/);
  assert.match(sdkEnvironment, /printf 'API token: '; read -r -s MMT_API_TOKEN; echo/);
  // Experimentを選んでいなければ、例はExperimentを名前で指定する。無ければstart_runが作る。
  assert.match(
    await copySnippet(page, guide, 'Pythonの例'),
    /start_run\(experiment_name="my-experiment", name="first-run"\)/,
  );
  assert.match(
    await copySnippet(page, guide, 'インストール'),
    /pip install 'mado-tracking\[telemetry\] @ git\+https:\/\/github\.com\/aida0710\/mado-ml-tracking\.git#subdirectory=python'/,
  );
  await guide.getByText(/長期の自動処理やworkerには、Service Account/).waitFor();
  assert.equal(await guide.getByRole('tab').count(), 0);
  assert.doesNotMatch(await guide.textContent(), /MLFLOW_|MLflow/);
  if (outputDirectory) await guide.screenshot({ path: `${outputDirectory}/01-settings-sdk.png` });
  await context.close();

  // Experimentsの画面: 選んだExperimentのIDが見出しと例に入る。
  const experimentPage = await openPage('editor', (api) => `/experiments?experiment=${api.state.experiments[0].id}`);
  const experiment = experimentPage.api.state.experiments[0];
  const header = experimentPage.page.locator('header.page-header');
  await header.getByRole('heading', { name: experiment.name }).waitFor();
  await header.locator('.copyable-value', { hasText: '実験ID' }).getByRole('button').click();
  assert.equal(await clipboard(experimentPage.page), experiment.id);
  const toggle = header.getByRole('button', { name: 'SDKで記録' });
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  const experimentGuide = await guideOf(experimentPage.page);
  assert.equal(await copyValueOf(experimentPage.page, experimentGuide, '実験ID'), experiment.id);
  const experimentEnvironment = await copySnippet(experimentPage.page, experimentGuide, '環境変数');
  assert.match(experimentEnvironment, new RegExp(`export MMT_EXPERIMENT_ID=${experiment.id}\n`));
  assert.match(
    await copySnippet(experimentPage.page, experimentGuide, 'Pythonの例'),
    /start_run\(name="first-run"\)/,
  );
  if (outputDirectory)
    await experimentPage.page.screenshot({ path: `${outputDirectory}/02-experiment-guide.png` });

  await experimentGuide.getByRole('button', { name: 'このProject用のAPI tokenを発行' }).click();
  const dialog = experimentPage.page.getByRole('dialog');
  await dialog.waitFor();
  // 案内のボタンは、記録の用途とそのscopeにチェックを入れた状態でダイアログを開く。
  assert.equal(
    await dialog.getByRole('radio', { name: 'SDKから記録する' }).isChecked(),
    true,
  );
  const selected = await dialog
    .locator('.checkbox-list input[type=checkbox]:checked')
    .evaluateAll((elements) =>
      elements.map((element) => element.closest('label').textContent.split(' — ')[0].trim()),
    );
  assert.deepEqual(selected.sort(), RECORDING_SCOPES);
  await dialog.getByLabel('名前').fill('recording-sdk');
  await dialog.getByRole('button', { name: '保存' }).click();
  await dialog.getByText('API tokenは一度だけ表示されます', { exact: false }).waitFor();
  const created = experimentPage.api.state.tokens.at(-1);
  assert.deepEqual([...created.scopes].sort(), RECORDING_SCOPES);
  assert.equal(created.projectId, experimentPage.api.state.project.id);
  await dialog.getByRole('button', { name: '閉じる' }).last().click();
  await toggle.click();
  assert.equal(await experimentPage.page.locator('section.recording-connection').count(), 0);
  await experimentPage.context.close();

  // viewerは案内を読めるが、書き込みのscopeを持てないので、記録用のtokenのボタンが出ない。
  const viewer = await openPage('viewer', (api) => `/experiments?experiment=${api.state.experiments[0].id}`);
  await viewer.page.locator('header.page-header').getByRole('button', { name: 'SDKで記録' }).click();
  const viewerGuide = await guideOf(viewer.page);
  assert.equal(
    await viewerGuide.getByRole('button', { name: 'このProject用のAPI tokenを発行' }).count(),
    0,
  );
  await viewer.context.close();
  console.log('recording connection guide: ok');
} finally {
  await browser.close();
}
