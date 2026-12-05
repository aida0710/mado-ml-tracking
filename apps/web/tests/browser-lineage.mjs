import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createBrowserApi } from './browserApi.mjs';

const modulePath = process.env.MMT_PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set MMT_PLAYWRIGHT_MODULE to an installed Playwright index.mjs');
const { chromium } = await import(pathToFileURL(modulePath).href);
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox'],
  ...(process.env.MMT_CHROMIUM_PATH ? { executablePath: process.env.MMT_CHROMIUM_PATH } : {}),
});
const context = await browser.newContext({
  locale: 'ja-JP',
  viewport: { width: 1440, height: 1000 },
});
const base = process.env.MMT_WEB_URL ?? 'http://127.0.0.1:6085';
const directory = process.env.MMT_SCREENSHOT_DIR;
const api = createBrowserApi();
api.state.loggedIn = true;
api.state.project.name = '音声モデル研究';
const projectId = api.state.project.id;
const projectPath = `/projects/${projectId}`;
const dataset = api.state.datasetVersions[0];
const model = api.state.modelVersions[0];
const code = api.state.codeVersions[0];
const [training, evaluation, processing] = api.state.runs;
training.name = '音声モデル学習';
training.kind = 'training';
training.status = 'finished';
training.inputDatasetVersionIds = [dataset.id];
evaluation.name = '音声品質の評価';
evaluation.status = 'finished';
processing.name = '音声の前処理';
processing.status = 'finished';
model.sourceRunId = training.id;
const fixtureId = (index) => `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const rawId = fixtureId(1);
dataset.parentDatasetVersionIds = [rawId];
api.state.datasetVersions.push({
  ...dataset,
  id: rawId,
  version: 'v0',
  parentDatasetVersionIds: [],
});
const graph = {
  nodes: [
    { id: rawId, kind: 'datasetVersion', label: '元の音声 v1' },
    { id: processing.id, kind: 'run', label: processing.name, status: 'finished' },
    { id: dataset.id, kind: 'datasetVersion', label: '学習用音声 v1' },
    { id: code.id, kind: 'codeVersion', label: '音声学習コード v1' },
    { id: training.id, kind: 'run', label: training.name, status: 'finished' },
    { id: fixtureId(2), kind: 'modelVersion', label: '学習元モデル v1' },
    { id: model.id, kind: 'modelVersion', label: '音声モデル v2' },
    { id: evaluation.id, kind: 'run', label: evaluation.name, status: 'finished' },
    { id: fixtureId(4), kind: 'run', label: '別の前処理', status: 'running' },
    { id: fixtureId(5), kind: 'datasetVersion', label: '別のデータセット v1' },
    { id: fixtureId(6), kind: 'codeVersion', label: '未使用のコード v1' },
  ],
  edges: [
    { source: rawId, target: processing.id, relation: 'input' },
    { source: processing.id, target: dataset.id, relation: 'output' },
    { source: rawId, target: dataset.id, relation: 'parentDataset' },
    { source: dataset.id, target: training.id, relation: 'input' },
    { source: code.id, target: training.id, relation: 'code' },
    { source: fixtureId(2), target: training.id, relation: 'model' },
    { source: fixtureId(2), target: model.id, relation: 'parentModel' },
    { source: training.id, target: model.id, relation: 'outputModel' },
    { source: model.id, target: evaluation.id, relation: 'model' },
    { source: rawId, target: fixtureId(4), relation: 'input' },
    { source: fixtureId(4), target: fixtureId(5), relation: 'output' },
  ],
};
// 数百の項目の来歴（模擬）。学習データ3つ、学習Run120本とそのモデル、評価Run60本、どこにも
// つながらない記録だけのRun60本。開いた直後に文字が読める倍率で新しいRunのまわりを見せるかを確かめる。
const manyTrainingRuns = 120;
const manyEvaluationRuns = 60;
const manyIsolatedRuns = 60;
function manyNodeGraph() {
  const manyId = (group, index) => `b${group}000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
  const nodes = [];
  const edges = [];
  for (let index = 0; index < 3; index += 1)
    nodes.push({ id: manyId(1, index), kind: 'datasetVersion', label: `学習用音声 v${index + 1}` });
  for (let index = 0; index < manyTrainingRuns; index += 1) {
    nodes.push({ id: manyId(2, index), kind: 'run', label: `学習 ${index + 1}`, status: 'finished' });
    nodes.push({ id: manyId(3, index), kind: 'modelVersion', label: `音声モデル v${index + 1}` });
    edges.push({ source: manyId(1, index % 3), target: manyId(2, index), relation: 'input' });
    edges.push({ source: manyId(2, index), target: manyId(3, index), relation: 'outputModel' });
  }
  for (let index = 0; index < manyEvaluationRuns; index += 1) {
    nodes.push({ id: manyId(4, index), kind: 'run', label: `評価 ${index + 1}`, status: 'finished' });
    edges.push({ source: manyId(3, manyTrainingRuns - 1 - index), target: manyId(4, index), relation: 'model' });
  }
  for (let index = 0; index < manyIsolatedRuns; index += 1)
    nodes.push({ id: manyId(5, index), kind: 'run', label: `記録だけのRun ${index + 1}`, status: 'finished' });
  // 新しい順。いちばん新しいRunは記録だけのもの（つながりが無い）で、その次が最後の評価。
  return { graph: { nodes, edges }, newestRunIds: [manyId(5, manyIsolatedRuns - 1), manyId(4, manyEvaluationRuns - 1)] };
}
const manyNodes = manyNodeGraph();
let servedLineage = graph;
let servedNewestRunIds = null;
const requests = [];
await context.route(
  (url) => url.pathname.startsWith('/api/'),
  async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    requests.push({ path, method: request.method() });
    const reply = (payload) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(payload) });
    if (path === `${projectPath}/lineage`) return reply(servedLineage);
    if (path === `${projectPath}/runs/search` && servedNewestRunIds)
      return reply({
        items: servedNewestRunIds.map((id) => ({ ...api.state.runs[0], id, name: id })),
        nextCursor: null,
      });
    if (path === `${projectPath}/model-versions/${model.id}`)
      return reply({
        model: api.state.models[0],
        version: model,
        aliases: [],
      });
    if (path.endsWith('/evaluation-comparison'))
      return reply({
        status: 'baseline_missing',
        modelId: model.modelId,
        candidateVersionId: model.id,
        baselineAlias: 'production',
        baselineVersionId: null,
        candidateRunId: null,
        baselineRunId: null,
        referenceDatasetVersionIds: [],
        codeVersionId: null,
        evaluationRuleId: null,
        metrics: [],
      });
    if (path === `${projectPath}/model-versions/${model.id}/evaluations`)
      return reply({ modelVersionId: model.id, items: [], nextCursor: null });
    if (path.endsWith('/saved-views')) return reply({ items: [] });
    if (path === `${projectPath}/comments`) return reply({ items: [], nextCursor: null });
    return api.route(route);
  },
);
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && /TypeError:|ReferenceError:/.test(message.text()))
    pageErrors.push(message.text());
});
// 全体の図は、ほかの項目と関係を持つ項目だけを描く。
const relatedNodeIds = new Set(graph.edges.flatMap((edge) => [edge.source, edge.target]));
const relatedNodeCount = graph.nodes.filter((item) => relatedNodeIds.has(item.id)).length;
const canvas = () => page.locator('.lineage-canvas');
const node = (id) => canvas().locator(`.react-flow__node[data-id="${id}"]`);
const viewport = () => canvas().locator('.react-flow__viewport');
async function screenshot(name) {
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: `${directory}/${name}.png`, fullPage: true });
}
async function switchLanguage(name) {
  await page.getByRole('button', { name: /^(Language|表示言語):/ }).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
}
async function waitForViewportChange(previous) {
  await page.waitForFunction(
    (style) =>
      document.querySelector('.lineage-canvas .react-flow__viewport')?.getAttribute('style') !==
      style,
    previous,
  );
}
async function assertNoPageOverflow() {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
}

try {
  console.log('Lineage: every MMT node and relation appears, with the overview');
  await page.goto(`${base}${projectPath}/lineage`);
  await node(training.id).waitFor();
  assert.equal(await canvas().locator('.react-flow__node').count(), relatedNodeCount);
  assert.equal(await canvas().locator('.react-flow__edge').count(), graph.edges.length);
  await canvas().getByRole('img', { name: 'グラフの全体図' }).waitFor();
  await assertNoPageOverflow();
  const startWrites = requests.filter((request) => request.method !== 'GET').length;

  console.log('Lineage: controls zoom, fit and pan the graph');
  const beforeZoom = await viewport().getAttribute('style');
  await canvas().getByRole('button', { name: '拡大', exact: true }).click();
  await waitForViewportChange(beforeZoom);
  await canvas().getByRole('button', { name: '全体を表示', exact: true }).click();
  const bounds = await canvas().boundingBox();
  const beforePan = await viewport().getAttribute('style');
  await page.mouse.move(bounds.x + 24, bounds.y + 24);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 84, bounds.y + 50, { steps: 8 });
  await page.mouse.up();
  await waitForViewportChange(beforePan);

  console.log('Lineage: search selects an item, traces each direction and preserves locale state');
  const search = page.getByRole('searchbox', { name: 'グラフ内を検索' });
  await search.fill(training.name);
  await page
    .getByRole('region', { name: 'グラフ内の検索結果' })
    .getByRole('button', { name: /音声モデル学習/ })
    .click();
  await node(training.id).locator('[data-selected]').waitFor();
  await page.getByRole('button', { name: '生成元', exact: true }).click();
  assert.ok(
    await node(dataset.id).evaluate((element) =>
      element.classList.contains('lineage-flow-node--path'),
    ),
  );
  assert.ok(
    await node(model.id).evaluate((element) =>
      element.classList.contains('lineage-flow-node--muted'),
    ),
  );
  assert.ok(
    await node(fixtureId(4)).evaluate((element) =>
      element.classList.contains('lineage-flow-node--muted'),
    ),
  );
  await page.getByRole('button', { name: '生成先', exact: true }).click();
  assert.ok(
    await node(model.id).evaluate((element) =>
      element.classList.contains('lineage-flow-node--path'),
    ),
  );
  assert.ok(
    await node(dataset.id).evaluate((element) =>
      element.classList.contains('lineage-flow-node--muted'),
    ),
  );
  await page.getByRole('button', { name: '前後', exact: true }).click();
  await search.fill('Corpus draft');
  const lineageReads = requests.filter((request) => request.path.endsWith('/lineage')).length;
  await switchLanguage('English');
  assert.equal(
    await page.getByRole('searchbox', { name: 'Search graph' }).inputValue(),
    'Corpus draft',
  );
  await node(training.id).locator('[data-selected]').waitFor();
  await canvas().getByRole('button', { name: 'Zoom in', exact: true }).waitFor();
  assert.equal(
    requests.filter((request) => request.path.endsWith('/lineage')).length,
    lineageReads,
  );
  await page.getByRole('searchbox', { name: 'Search graph' }).fill('');
  await screenshot('lineage-desktop-en');
  await switchLanguage('日本語');
  await screenshot('lineage-desktop-ja');
  await page.getByRole('button', { name: '選択を解除', exact: true }).click();
  const position = await node(training.id).evaluate((element) => element.style.transform);
  await node(training.id).focus();
  await page.keyboard.press('Enter');
  await node(training.id).locator('[data-selected]').waitFor();
  await page.keyboard.press('Delete');
  await page.keyboard.press('ArrowRight');
  assert.equal(await canvas().locator('.react-flow__node').count(), relatedNodeCount);
  assert.equal(await node(training.id).evaluate((element) => element.style.transform), position);
  assert.equal(requests.filter((request) => request.method !== 'GET').length, startWrites);
  await page.locator('.lineage-selection').getByRole('link', { name: '詳細を開く' }).click();
  await page.waitForURL(`${base}${projectPath}/runs/${training.id}`);

  console.log('Lineage: items without relations stay out of the full graph until asked for');
  await page.goto(`${base}${projectPath}/lineage`);
  await node(training.id).waitFor();
  const unrelatedNotice = page.getByTestId('lineage-unrelated');
  assert.match(await unrelatedNotice.innerText(), new RegExp(`${graph.nodes.length - relatedNodeCount}件`));
  await unrelatedNotice.getByRole('button', { name: 'つながりの無い項目も表示', exact: true }).click();
  await canvas().locator('.react-flow__node').nth(graph.nodes.length - 1).waitFor();
  assert.equal(await canvas().locator('.react-flow__node').count(), graph.nodes.length);
  await unrelatedNotice.getByRole('button', { name: 'つながりのある項目だけ表示', exact: true }).click();
  await canvas().locator('.react-flow__node').nth(relatedNodeCount - 1).waitFor();
  assert.equal(await canvas().locator('.react-flow__node').count(), relatedNodeCount);

  console.log('Lineage: pressing an item name selects it instead of leaving the page');
  await page.goto(`${base}${projectPath}/lineage`);
  await node(training.id).waitFor();
  assert.equal(await node(training.id).getByRole('link').count(), 0);
  await node(evaluation.id).locator('.lineage-node-card__title').click();
  await node(evaluation.id).locator('[data-selected]').waitFor();
  assert.equal(page.url(), `${base}${projectPath}/lineage`);
  await page.locator('.lineage-selection').getByRole('link', { name: '詳細を開く' }).click();
  await page.waitForURL(`${base}${projectPath}/runs/${evaluation.id}`);

  console.log('Lineage: version focus keeps its nearby graph and can return to the full graph');
  await page.goto(`${base}${projectPath}/lineage?focus=${dataset.id}`);
  await page.getByTestId('lineage-focus').waitFor();
  await node(dataset.id).locator('[data-selected]').waitFor();
  assert.ok((await canvas().locator('.react-flow__node').count()) < graph.nodes.length);
  await page
    .getByTestId('lineage-focus')
    .getByRole('button', { name: '全体を表示', exact: true })
    .click();
  await page.getByTestId('lineage-focus').waitFor({ state: 'detached' });
  // 全体の図は別の図として描き直すので、絞った図が消えてから全部の項目が並ぶまで待つ。
  await canvas().locator('.react-flow__node').nth(relatedNodeCount - 1).waitFor();
  assert.equal(await canvas().locator('.react-flow__node').count(), relatedNodeCount);

  console.log(
    'Lineage: the narrow view leads with the relation list and the graph remains inside the page',
  );
  await page.setViewportSize({ width: 320, height: 720 });
  await page.locator('.lineage-graph.narrow').waitFor();
  assert.ok(await page.locator('.graph-relations').evaluate((element) => element.open));
  assert.ok(
    await page.evaluate(() => {
      const relations = document.querySelector('.graph-relations');
      const graph = document.querySelector('.lineage-canvas');
      return Boolean(relations.compareDocumentPosition(graph) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
  );
  await assertNoPageOverflow();
  await canvas().scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'ダークテーマ', exact: true }).click();
  await screenshot('lineage-mobile-dark');

  console.log('Lineage: the existing model training ancestry uses the same graph');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}${projectPath}/models/${model.modelId}/versions/${model.id}`);
  await page.locator('.model-version-lineage .react-flow__node').first().waitFor();
  assert.ok((await page.locator('.model-version-lineage .react-flow__node').count()) >= 3);
  await page.locator('.model-version-lineage').scrollIntoViewIfNeeded();
  // 読み込みが進むたびに作り直す帯でも、開いた直後の表示位置が届き、左下の拡大・縮小のボタンは
  // どのカードにも重ならない。
  const bandLayout = () =>
    page.locator('.model-version-lineage').evaluate((band) => {
      const controls = band.querySelector('.react-flow__controls').getBoundingClientRect();
      const overlapsControls = (card) =>
        card.left < controls.right && controls.left < card.right && card.top < controls.bottom && controls.top < card.bottom;
      const transform = band.querySelector('.react-flow__viewport').style.transform;
      return {
        zoom: Number(/scale\(([\d.]+)\)/.exec(transform)?.[1]),
        cardsUnderControls: [...band.querySelectorAll('.react-flow__node')]
          .filter((card) => overlapsControls(card.getBoundingClientRect())).length,
      };
    });
  await page.waitForFunction(() => {
    const transform = document.querySelector('.model-version-lineage .react-flow__viewport')?.style.transform;
    return transform !== undefined && transform !== 'translate(0px, 0px) scale(1)';
  }).catch(() => undefined);
  const band = await bandLayout();
  assert.ok(band.zoom >= 0.85, `band zoom ${band.zoom} keeps labels readable`);
  assert.equal(band.cardsUnderControls, 0, 'the zoom controls cover no card in the model version band');
  await screenshot('lineage-model-dark');
  await page.getByRole('link', { name: 'このモデルのLineage', exact: true }).click();
  await page.waitForURL(`${base}${projectPath}/lineage?focus=${model.id}`);
  await page.getByTestId('lineage-focus').waitFor();
  await node(rawId).waitFor();
  assert.equal(await canvas().locator('.react-flow__node').count(), 8);
  assert.equal(await node(fixtureId(4)).count(), 0);
  assert.equal(await node(fixtureId(5)).count(), 0);
  assert.equal(await node(fixtureId(6)).count(), 0);
  await page.getByRole('searchbox', { name: 'グラフ内を検索' }).fill('音声モデル学習');
  await page.getByRole('region', { name: 'グラフ内の検索結果' })
    .getByRole('button', { name: /音声モデル学習/ }).click();
  await screenshot('lineage-model-focused');

  console.log('Lineage: hundreds of items open at a readable zoom around the newest connected Run');
  servedLineage = manyNodes.graph;
  servedNewestRunIds = manyNodes.newestRunIds;
  await page.goto(`${base}${projectPath}/lineage`);
  const newestConnected = manyNodes.newestRunIds[1];
  await node(newestConnected).waitFor();
  const zoom = await viewport().evaluate((element) =>
    Number(/scale\(([\d.]+)\)/.exec(element.style.transform)?.[1]),
  );
  assert.ok(zoom >= 0.85, `initial zoom ${zoom} keeps labels readable`);
  const pane = await canvas().locator('.lineage-canvas-pane').boundingBox();
  const start = await node(newestConnected).boundingBox();
  assert.ok(
    start.x >= pane.x && start.x + start.width <= pane.x + pane.width &&
      start.y >= pane.y && start.y + start.height <= pane.y + pane.height,
    'the newest connected Run is inside the graph pane',
  );
  const overview = await canvas().getByRole('img', { name: 'グラフの全体図' }).boundingBox();
  assert.ok(overview.x >= pane.x + pane.width, 'the overview sits beside the graph, not over it');
  await screenshot('lineage-many-nodes');
  await canvas().getByRole('button', { name: '全体を表示', exact: true }).click();
  await page.waitForTimeout(400);
  await screenshot('lineage-many-nodes-fit');
  servedLineage = graph;
  servedNewestRunIds = null;

  console.log('Lineage: viewers can inspect the graph without writing data');
  api.state.project.role = 'viewer';
  api.state.user.isAdmin = false;
  await page.goto(`${base}${projectPath}/lineage`);
  await node(training.id).waitFor();
  const viewerWrites = requests.filter((request) => request.method !== 'GET').length;
  await page.getByRole('searchbox', { name: 'グラフ内を検索' }).fill(training.name);
  await page
    .getByRole('region', { name: 'グラフ内の検索結果' })
    .getByRole('button', { name: /音声モデル学習/ })
    .click();
  await page.getByRole('button', { name: '生成元', exact: true }).click();
  assert.equal(requests.filter((request) => request.method !== 'GET').length, viewerWrites);
  assert.deepEqual(pageErrors, []);
  if (directory)
    await writeFile(
      `${directory}/browser-result.json`,
      JSON.stringify(
        {
          checks: [
            'all node kinds and relations',
            'zoom/fit/pan/minimap',
            'search and upstream/downstream',
            'keyboard selection and read-only graph',
            'locale preserves selection/input and does not refetch',
            'detail navigation',
            'item name selects instead of navigating',
            'hundreds of items open readable beside the overview',
            'version focus',
            '320px/table order/dark theme',
            'model training graph',
            'model page opens complete ancestry without shared sibling branches',
            'viewer',
          ],
          pageErrors,
        },
        null,
        2,
      ),
    );
  console.log('Lineage browser checks passed.');
} catch (failure) {
  console.error('Page errors:', pageErrors);
  console.error('Page alerts:', await page.getByRole('alert').allTextContents());
  await screenshot('lineage-failure');
  throw failure;
} finally {
  await browser.close();
}
