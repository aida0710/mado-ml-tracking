// 分布（Distribution）のブラウザでの確認。Runの詳細の分布のパネル（棒グラフ・ヒストグラム・評価値、
// 推移への切り替え）、比較の画面のRunごとの棒、データセットのバージョンの分布（ほかのバージョンとの
// 比較、合計、割合、削除、作成元のRunの分布）。APIは模擬API（distributionsMock.mjs）。
// MMT_SCREENSHOT_DIRがあれば、広い画面と狭い画面、ライトとダークの画面を保存する。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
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
const DESKTOP = { width: 1440, height: 1000 };
const PHONE = { width: 390, height: 844 };
// 推移に切り替えたときに描くカテゴリの本数。残りは「その他」の1本になる。
const TREND_CATEGORIES = 3;
// 横棒のラベルの列の幅の上限（styles/distributions.cssのfit-content(40%)）。
const LABEL_COLUMN_MAX_SHARE = 0.4;
// 実行中のRunの次のポーリング（EXECUTION_POLL_MS = 5秒）を待つ上限。開発サーバーの遅れの分を足す。
const NEXT_POLL_TIMEOUT_MS = 15_000;

const api = createBrowserApi();
api.state.loggedIn = true;
const projectId = api.state.project.id;
const projectBase = `${base}/projects/${projectId}`;
const [template] = api.state.runs;
let sequence = 9500;
const identifier = () => `00000000-0000-4000-8000-${String(sequence++).padStart(12, '0')}`;
const timestampOf = (minutes) => new Date(Date.UTC(2026, 9, 8, 0, minutes)).toISOString();

// フィクスチャのRunを入れ替え、この確認のRunだけを使う。
api.state.runs.length = 0;
const addRun = (name, tags) => {
  const run = {
    ...template,
    id: identifier(),
    name,
    status: 'finished',
    parameters: {},
    recordedParameters: {},
    tags,
    latestMetrics: { 'train/loss': 0.2 },
    startedAt: '2026-10-08T00:00:00Z',
    endedAt: '2026-10-08T02:00:00Z',
  };
  api.state.runs.push(run);
  return run;
};
const preprocessRun = addRun('preprocess-a', { corpus: 'web' });
const secondRun = addRun('preprocess-b', { corpus: 'web' });
const thirdRun = addRun('preprocess-c', { corpus: 'broadcast' });

const record = ({ key, source, content, unit = null, minutes = 0 }) => ({
  id: identifier(),
  projectId,
  key,
  unit,
  ...content,
  source,
  timestamp: timestampOf(minutes),
  createdAt: timestampOf(minutes),
});
const amount = (values) => ({
  kind: 'categorical',
  valueType: 'amount',
  categories: Object.entries(values).map(([label, value]) => ({ label, value })),
});
const score = (values) => ({ ...amount(values), valueType: 'score' });
const LONG_LABEL = 'mixed-language-and-code-switching-segments';
const languageHours = (scale) =>
  amount({
    ja: 120 * scale,
    en: 340 * scale,
    zh: 80 * scale,
    ko: 45 * scale,
    fr: 30 * scale,
    de: 28 * scale,
    es: 22 * scale,
    [LONG_LABEL]: 12 * scale,
    unknown: 5 * scale,
  });
const segmentSeconds = (values) => ({ kind: 'histogram', edges: [0, 2, 5, 10, 20, 30], values });
const records = api.state.distributions.records;
// 前処理を15分おきに記録したRun。最後のstepが最新の分布。
for (const step of [0, 1, 2, 3, 4])
  records.push(
    record({
      key: 'language_hours',
      unit: 'hours',
      source: { kind: 'run', runId: preprocessRun.id, step },
      content: languageHours((step + 1) / 5),
      minutes: step * 15,
    }),
  );
records.push(
  record({
    key: 'segment_seconds',
    unit: 'count',
    source: { kind: 'run', runId: preprocessRun.id, step: 4 },
    content: segmentSeconds([400, 1200, 900, 300, 60]),
  }),
  record({
    key: 'language_error_rate',
    source: { kind: 'run', runId: preprocessRun.id, step: 4 },
    content: score({ ja: 0.08, en: 0.05, zh: 0.12, ko: 0.1 }),
  }),
  record({
    key: 'language_hours',
    unit: 'hours',
    source: { kind: 'run', runId: secondRun.id, step: 2 },
    content: languageHours(0.6),
  }),
  record({
    key: 'language_hours',
    unit: 'hours',
    source: { kind: 'run', runId: thirdRun.id, step: 3 },
    content: amount({ ja: 300, en: 40, ko: 90 }),
  }),
);

// データセットの3つのバージョン。v1とv2に分布を付け、v3は作成元のRunだけを持つ。
const [firstVersion] = api.state.datasetVersions;
const addVersion = (version, changes = {}) => {
  const added = { ...firstVersion, id: identifier(), version, digest: `digest-${version}`, ...changes };
  api.state.datasetVersions.push(added);
  return added;
};
const secondVersion = addVersion('v2');
const derivedVersion = addVersion('v3', { sourceRunId: preprocessRun.id });
api.state.datasets[0].latestVersion = 'v3';
const versionRecord = (version, key, content, unit) =>
  record({ key, unit, source: { kind: 'dataset_version', datasetVersionId: version.id }, content });
records.push(
  versionRecord(firstVersion, 'language_hours', amount({ ja: 210, en: 520, zh: 95, ko: 60 }), 'hours'),
  versionRecord(firstVersion, 'segment_seconds', segmentSeconds([800, 2100, 1500, 400, 90]), 'count'),
  versionRecord(secondVersion, 'language_hours', amount({ ja: 260, en: 480, zh: 130, fr: 40 }), 'hours'),
  versionRecord(secondVersion, 'segment_seconds', segmentSeconds([700, 2300, 1600, 500, 120]), 'count'),
);

// パネルの編集画面が、分布のkeyの一覧の読み込み中と失敗を出すことを確かめる間だけ、一覧の応答を
// 止める（Promiseが解けるまで待たせる）か、失敗させる。
let heldDistributionKeys = null;
let isDistributionKeysFailing = false;

const context = await browser.newContext({ locale: 'ja-JP', viewport: DESKTOP });
await context.route(
  (url) => url.pathname.startsWith('/api/'),
  async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const reply = (payload) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
    if (url.pathname.endsWith('/distributions/keys')) {
      if (isDistributionKeysFailing)
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'The distribution keys are unavailable', code: 'service_unavailable' }),
        });
      if (heldDistributionKeys) await heldDistributionKeys;
    }
    // メトリクスの線はこの確認の対象ではない。パネルが描けるだけの空の応答を返す。
    if (url.pathname.endsWith('/metrics/series') && request.method() === 'POST') {
      const body = request.postDataJSON();
      return reply({
        series: body.runIds.flatMap((runId) =>
          body.keys.map((key) => ({ runId, key, points: [], sampled: false, totalPoints: 0, nanCount: 0, droppedPoints: 0 })),
        ),
      });
    }
    if (url.pathname.endsWith('/resume-events')) return reply({ items: [], segments: [] });
    return api.route(route);
  },
);
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

const callsTo = (suffix, method = 'POST') =>
  api.state.calls.filter((call) => call.method === method && call.path.endsWith(suffix));
async function screenshot(name) {
  if (!screenshotDirectory) return;
  await mkdir(screenshotDirectory, { recursive: true });
  await page.screenshot({ path: `${screenshotDirectory}/${name}.png`, fullPage: true });
}
async function setTheme(theme) {
  await page.evaluate((value) => localStorage.setItem('mmt.theme', value), theme);
  await page.reload();
}
/** 広い画面と狭い画面、ライトとダークで同じ画面を撮る。`ready`は撮る状態にして描き終わるのを待つ。 */
async function screenshotVariants(name, ready) {
  for (const theme of ['light', 'dark']) {
    await setTheme(theme);
    for (const [size, viewport] of [
      ['desktop', DESKTOP],
      ['narrow', PHONE],
    ]) {
      await page.setViewportSize(viewport);
      await ready();
      await screenshot(`${name}-${size}-${theme}`);
    }
  }
  await page.setViewportSize(DESKTOP);
  await setTheme('light');
}
const panel = (title) =>
  page.locator('.chart-panel', { has: page.getByRole('heading', { name: title, exact: true }) });
const panelTitles = () => page.locator('.chart-panel h3').allTextContents();
const card = (title) =>
  page.locator('.distribution-card', { has: page.getByRole('heading', { name: title, exact: true }) });
const barLabels = (scope) => scope.locator('.distribution-bar-label').allTextContents();

try {
  console.log('Browser check: Run detail places one bar chart per distribution key first');
  await page.goto(`${projectBase}/runs/${preprocessRun.id}`);
  await panel('language_hours').locator('.distribution-bar').first().waitFor();
  assert.deepEqual(await panelTitles(), [
    'language_error_rate',
    'language_hours',
    'segment_seconds',
    'train/loss',
  ]);
  const hourLabels = await barLabels(panel('language_hours'));
  assert.equal(hourLabels[0], 'en', 'the largest category comes first');
  assert.ok(hourLabels.includes(LONG_LABEL), 'a long label is kept whole in the text');
  const longLabel = await panel('language_hours')
    .locator('.distribution-bar-label', { hasText: LONG_LABEL })
    .evaluate((element) => ({
      hasTitle: element.title === element.textContent,
      share: element.getBoundingClientRect().width / element.parentElement.getBoundingClientRect().width,
    }));
  assert.ok(longLabel.hasTitle, 'a long label is readable in its title');
  assert.ok(longLabel.share <= LABEL_COLUMN_MAX_SHARE, `the label column takes ${longLabel.share} of the chart`);
  await panel('segment_seconds').locator('.histogram-bars rect').first().waitFor();
  assert.equal(await panel('segment_seconds').locator('.histogram-bars rect').count(), 5);
  await panel('language_error_rate').locator('.distribution-bar').first().waitFor();

  console.log('Browser check: keyboard reads the value of a category');
  const bars = panel('language_hours').locator('.distribution-bars');
  await bars.focus();
  await page.keyboard.press('ArrowDown');
  const tooltip = panel('language_hours').locator('.chart-tooltip');
  await tooltip.waitFor();
  assert.match(await tooltip.textContent(), /^en/);
  await page.keyboard.press('Escape');
  await tooltip.waitFor({ state: 'detached' });

  console.log('Browser check: switch a panel to the trend of each category');
  await panel('language_hours').getByRole('button', { name: '図を設定' }).click();
  const settings = page.getByRole('dialog', { name: '図を設定' });
  await settings.getByRole('combobox', { name: '表示' }).selectOption('lines');
  await settings.getByLabel('カテゴリの数').fill(String(TREND_CATEGORIES));
  await settings.getByRole('button', { name: '保存' }).click();
  await panel('language_hours').locator('.chart-line').first().waitFor();
  assert.equal(
    await panel('language_hours').locator('.chart-line').count(),
    TREND_CATEGORIES + 1,
    'the shown categories and one line of the others',
  );
  assert.ok(
    callsTo('/distributions/history', 'GET').some((call) => call.path.includes(preprocessRun.id)),
    'the trend reads the history of the Run',
  );
  const stored = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    `mmt.chartPanels.v2:${projectId}:runDetail`,
  );
  assert.deepEqual(
    stored.panels
      .filter((item) => item.kind === 'distribution' && item.distributionKey === 'language_hours')
      .map((item) => [item.display, item.maxCategories]),
    [['lines', TREND_CATEGORIES]],
  );
  await screenshotVariants('run-detail-distributions', () =>
    panel('segment_seconds').locator('.histogram-bars rect').first().waitFor(),
  );

  console.log('Browser check: a running Run keeps the open editor while new distributions arrive');
  preprocessRun.status = 'running';
  await page.goto(`${projectBase}/runs/${preprocessRun.id}`);
  await panel('language_error_rate').locator('.distribution-bar').first().waitFor();
  await panel('language_error_rate').getByRole('button', { name: '図を設定' }).click();
  const liveSettings = page.getByRole('dialog', { name: '図を設定' });
  await liveSettings.waitFor();
  records.push(
    record({
      key: 'language_error_rate',
      source: { kind: 'run', runId: preprocessRun.id, step: 5 },
      content: score({ ja: 0.07, en: 0.05, zh: 0.11, ko: 0.09, fr: 0.2 }),
    }),
  );
  await page.waitForResponse(
    (response) => response.url().endsWith('/distributions/keys') && response.request().method() === 'POST',
    { timeout: NEXT_POLL_TIMEOUT_MS },
  );
  await panel('language_error_rate').locator('.distribution-bar-label', { hasText: 'fr' }).waitFor({
    timeout: NEXT_POLL_TIMEOUT_MS,
  });
  assert.ok(await liveSettings.isVisible(), 'polling does not close the editor');
  await liveSettings.getByRole('button', { name: 'キャンセル' }).click();
  preprocessRun.status = 'finished';

  console.log('Browser check: Run list averages the top Runs and keeps the target select while it changes');
  api.state.calls.length = 0;
  await page.goto(`${projectBase}/experiments?charts=1`);
  const averaged = panel('language_hours');
  await averaged.locator('.distribution-bar').first().waitFor();
  const listQuery = callsTo('/distributions/query').find((call) => call.body.key === 'language_hours');
  assert.equal(listQuery.body.combine, 'mean');
  assert.ok(listQuery.body.search && !listQuery.body.runIds, 'the top Runs are chosen by the search');
  assert.equal(
    await averaged.locator('.distribution-bar-track').first().locator('.distribution-bar').count(),
    1,
    'the mean is one bar per category',
  );
  assert.deepEqual(await averaged.locator('.chart-legend-item').allTextContents(), ['全体の平均']);
  await screenshot('run-list-distributions-mean-desktop-light');
  await page.getByRole('checkbox', { name: `Runを選択: ${preprocessRun.name}` }).check();
  await page.getByRole('checkbox', { name: `Runを選択: ${thirdRun.name}` }).check();
  const chartTarget = page.getByRole('combobox', { name: '図にするRun' });
  await chartTarget.focus();
  await chartTarget.selectOption('selected');
  await page.waitForResponse(
    (response) =>
      response.url().endsWith('/distributions/keys') &&
      JSON.stringify(response.request().postDataJSON()?.runIds) === JSON.stringify([preprocessRun.id, thirdRun.id]),
  );
  // 対象を変えても、新しいkeyの一覧を待つ間にグリッドとツールバーを作り直さない。
  assert.ok(
    await chartTarget.evaluate((element) => element === document.activeElement),
    'the target select keeps focus',
  );

  console.log('Browser check: Compare draws one bar per Run in each category');
  // ここからの要求だけを見る（Runの詳細の要求と混ぜない）。
  api.state.calls.length = 0;
  await page.goto(`${projectBase}/compare?runs=${[preprocessRun.id, secondRun.id, thirdRun.id].join(',')}`);
  const compared = panel('language_hours');
  await compared.locator('.distribution-bar').first().waitFor();
  assert.equal(await compared.locator('.distribution-bar-track').first().locator('.distribution-bar').count(), 3);
  assert.equal(await compared.locator('.chart-legend-item').count(), 3);
  const compareQuery = callsTo('/distributions/query').find((call) => call.body.key === 'language_hours');
  assert.deepEqual(compareQuery.body, {
    runIds: [preprocessRun.id, secondRun.id, thirdRun.id],
    key: 'language_hours',
    combine: 'none',
  });
  // 1つのRunにしか記録の無いkeyも、残った棒がどのRunかを凡例に出す。
  const recordedByOneRun = panel('language_error_rate');
  await recordedByOneRun.locator('.distribution-bar').first().waitFor();
  assert.deepEqual(await recordedByOneRun.locator('.chart-legend-item').allTextContents(), [preprocessRun.name]);
  await screenshotVariants('compare-distributions', () => compared.locator('.distribution-bar').first().waitFor());

  console.log('Browser check: the panel editor shows and saves the same combine after switching to a score key');
  await compared.getByRole('button', { name: '図を設定' }).click();
  const compareSettings = page.getByRole('dialog', { name: '図を設定' });
  const combineSelect = compareSettings.getByRole('combobox', { name: 'まとめ方' });
  await combineSelect.selectOption('sum');
  await compareSettings.getByRole('combobox', { name: '分布のkey' }).selectOption('language_error_rate');
  // 評価値と分かれば合計は選べなくなる。そのとき選択欄は、保存する平均を出す。
  await combineSelect.locator('option[value="sum"]').waitFor({ state: 'detached' });
  assert.equal(await combineSelect.inputValue(), 'mean');
  await compareSettings.getByRole('button', { name: '保存' }).click();
  await compareSettings.waitFor({ state: 'detached' });
  const storedCompare = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    `mmt.chartPanels.v2:${projectId}:compare`,
  );
  assert.ok(
    storedCompare.panels.some(
      (item) => item.kind === 'distribution' && item.distributionKey === 'language_error_rate' && item.combine === 'mean',
    ),
    'the saved panel averages the score key, as the editor showed',
  );
  assert.ok(
    !storedCompare.panels.some((item) => item.kind === 'distribution' && item.combine === 'sum'),
    'no panel sums a score key',
  );

  console.log('Browser check: the panel editor waits for the distribution keys and shows their failure');
  // 配置を変えたページは、keyの一覧を待たずにグリッドを描く。そこで分布のパネルを足そうとする。
  let releaseDistributionKeys;
  heldDistributionKeys = new Promise((resolve) => {
    releaseDistributionKeys = resolve;
  });
  await page.goto(`${projectBase}/compare?runs=${[preprocessRun.id, secondRun.id, thirdRun.id].join(',')}`);
  await page.getByRole('button', { name: '図を追加' }).click();
  const adding = page.getByRole('dialog', { name: '図を追加' });
  // ラジオボタンは見えない入力で、押せるのはその名前の欄。
  const chooseDistributionKind = () => adding.locator('.chart-panel-kind-options label', { hasText: '分布' }).click();
  await chooseDistributionKind();
  await adding.getByText('読み込み中…').waitFor();
  assert.equal(await adding.getByText('まだ分布が記録されていません。').count(), 0, 'loading is not shown as no keys');
  heldDistributionKeys = null;
  releaseDistributionKeys();
  const addedKey = adding.getByRole('combobox', { name: '分布のkey' });
  await addedKey.waitFor();
  assert.equal(await addedKey.inputValue(), 'language_error_rate', 'the first key fills a draft opened before the keys');
  assert.ok(await adding.getByRole('button', { name: '保存' }).isEnabled());
  await adding.getByRole('button', { name: 'キャンセル' }).click();

  isDistributionKeysFailing = true;
  await page.reload();
  await page.getByRole('button', { name: '図を追加' }).click();
  await chooseDistributionKind();
  const retryKeys = adding.getByRole('button', { name: '再試行' });
  await retryKeys.waitFor();
  assert.equal(await adding.getByText('まだ分布が記録されていません。').count(), 0, 'a failure is not shown as no keys');
  isDistributionKeysFailing = false;
  await retryKeys.click();
  await adding.getByRole('combobox', { name: '分布のkey' }).waitFor();
  await adding.getByRole('button', { name: 'キャンセル' }).click();

  console.log('Browser check: a dataset version compares, sums and shows shares');
  api.state.calls.length = 0;
  const datasetId = api.state.datasets[0].id;
  await page.goto(`${projectBase}/datasets?id=${datasetId}&version=${firstVersion.id}`);
  const section = page.getByTestId('dataset-distributions');
  await card('language_hours').locator('.distribution-bar').first().waitFor();
  assert.equal(await section.locator('.distribution-card').count(), 2);
  await section.getByRole('checkbox', { name: 'v2', exact: true }).check();
  await card('language_hours').locator('.chart-legend-item').nth(1).waitFor();
  const versionQuery = callsTo('/distributions/query').find((call) => call.body.datasetVersionIds);
  assert.deepEqual(versionQuery.body.datasetVersionIds, [firstVersion.id, secondVersion.id]);
  await section.getByRole('checkbox', { name: '合計', exact: true }).check();
  // 合計は1本のグループになる。凡例はそのグループだけを、合計と分かる名前で出す。
  await card('language_hours').locator('.chart-legend-item').nth(1).waitFor({ state: 'detached' });
  assert.deepEqual(await card('language_hours').locator('.chart-legend-item').allTextContents(), ['全体の合計']);
  assert.ok(callsTo('/distributions/query').some((call) => call.body.combine === 'sum' && call.body.key === 'language_hours'));
  assert.equal(
    await card('language_hours').locator('.distribution-bar-track').first().locator('.distribution-bar').count(),
    1,
    'the sum is one bar per category',
  );
  await screenshot('dataset-version-distributions-sum-desktop-light');
  await section.getByRole('checkbox', { name: '割合', exact: true }).check();
  await card('language_hours').locator('.distribution-bars-axis span', { hasText: '%' }).first().waitFor();
  // 比べるバージョンは画面の状態で、テーマを変える再読み込みで消えるので、撮る前に選び直す。
  // 撮るのはバージョンごとの割合（合計しない）で、2つのバージョンの構成の違いが見える形。
  await screenshotVariants('dataset-version-distributions', async () => {
    await section.getByRole('checkbox', { name: 'v2', exact: true }).check();
    await section.getByRole('checkbox', { name: '合計', exact: true }).uncheck();
    await section.getByRole('checkbox', { name: '割合', exact: true }).check();
    await card('language_hours').locator('.chart-legend-item').nth(1).waitFor();
    await card('segment_seconds').locator('.histogram-outline').nth(1).waitFor();
  });

  console.log('Browser check: an editor deletes a wrong distribution after confirming');
  await page.goto(`${projectBase}/datasets?id=${datasetId}&version=${firstVersion.id}`);
  await card('segment_seconds').waitFor();
  await card('segment_seconds').getByRole('button', { name: '分布を削除: segment_seconds' }).click();
  const confirm = page.getByRole('dialog', { name: '分布を削除' });
  await confirm.getByRole('button', { name: '削除', exact: true }).click();
  await card('segment_seconds').waitFor({ state: 'detached' });
  assert.equal(callsTo('/distributions', 'DELETE').length, 0, 'the list path itself is never deleted');
  assert.equal(api.state.calls.filter((call) => call.method === 'DELETE' && call.path.includes('/distributions/')).length, 1);
  assert.equal(await page.getByTestId('dataset-distributions').locator('.distribution-card').count(), 1);

  console.log('Browser check: a version without distributions shows those of its source Run');
  await page.goto(`${projectBase}/datasets?id=${datasetId}&version=${derivedVersion.id}`);
  const fromRun = page.getByTestId('source-run-distributions');
  await fromRun.locator('.distribution-card').first().waitFor();
  assert.deepEqual(await fromRun.locator('.distribution-card h4').allTextContents(), [
    'language_error_rate',
    'language_hours',
    'segment_seconds',
  ]);
  await fromRun.locator('.histogram-bars rect').first().waitFor();
  // 凡例は短いIDではなく、生成元Runの名前で出す。
  await fromRun.locator('.chart-legend-item', { hasText: preprocessRun.name }).first().waitFor();
  assert.deepEqual(
    [...new Set(await fromRun.locator('.chart-legend-item').allTextContents())],
    [preprocessRun.name],
  );
  await screenshot('dataset-source-run-distributions-desktop-light');

  assert.deepEqual(pageErrors, []);
  console.log('Browser check: distributions passed');
} finally {
  await browser.close();
}
