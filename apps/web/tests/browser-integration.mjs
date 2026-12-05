import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { openProjectCreation } from './projectCreation.mjs';
import { closeUploadDialog, uploadOneFile } from './uploadDialog.mjs';

const { chromium } = await import(pathToFileURL(process.env.MMT_PLAYWRIGHT_MODULE).href);
const base = process.env.MMT_WEB_URL ?? 'http://127.0.0.1:5182';
assert.equal(
  new URL(base).hostname,
  '127.0.0.1',
  'This verification creates records in the local development app',
);
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MMT_CHROMIUM_PATH,
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ locale: 'ja-JP', viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const screenshotDirectory = process.env.MMT_SCREENSHOT_DIR;
const json = async (path) => {
  const response = await page.request.get(`${base}/api${path}`);
  assert.equal(response.ok(), true, `${path}: ${response.status()}`);
  return response.json();
};
// ProjectのRunを新しい順に返す（POST /runs/searchの最初のページ）。
const searchRuns = async (projectId) => {
  const response = await page.request.post(`${base}/api/projects/${projectId}/runs/search`, {
    headers: { Origin: new URL(base).origin },
    data: {},
  });
  assert.equal(response.ok(), true, `runs/search: ${response.status()}`);
  return (await response.json()).items;
};
const fill = (name, value) =>
  page.getByRole('dialog').getByLabel(name, { exact: false }).fill(value);
const select = (name, value) =>
  page.getByRole('dialog').getByLabel(name, { exact: false }).selectOption(value);
const submit = async (name = '保存') => {
  const versionSave = page.getByRole('dialog').getByTestId('code-version-save');
  if (name === '保存' && await versionSave.count()) await versionSave.click();
  else await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
};
const screenshot = async (name) => {
  if (screenshotDirectory) {
    await mkdir(screenshotDirectory, { recursive: true });
    await page.screenshot({ path: `${screenshotDirectory}/${name}.png`, fullPage: true });
  }
};
try {
  await page.goto(base);
  await page.getByLabel('メールアドレス').fill('admin@localhost');
  await page.getByLabel('表示名').fill('開発管理者');
  await page.getByRole('button', { name: '開発モードでログイン' }).click();
  await page.getByRole('navigation').waitFor();
  const projects = await json('/projects');
  const demo = projects.items.find((project) => project.name === 'mado ML Tracking Demo');
  if (demo) {
    await page.goto(`${base}/projects/${demo.id}/experiments`);
    await page.getByRole('link', { name: 'CPU linear regression', exact: true }).waitFor();
    await screenshot('runs-real-light');
    const demoRuns = await searchRuns(demo.id);
    const training = demoRuns.find((run) => run.name === 'CPU linear regression');
    await page.goto(`${base}/projects/${demo.id}/runs/${training.id}`);
    // Metricsのタブは、記録したメトリクスごとに図を1つ出す。線が描けたら図が出ている。
    await page.locator('.chart-panel .chart-line').first().waitFor();
    await screenshot('run-real-detail');
    const audio = demoRuns.find((run) => run.name === 'Generated audio sample');
    await page.goto(`${base}/projects/${demo.id}/runs/${audio.id}?tab=artifacts`);
    await page.locator('audio').waitFor({ state: 'attached' });
    await page.waitForFunction(() => document.querySelector('audio')?.duration === 1);
    console.log('Real API: metrics chart and streamed one-second audio passed');
  }

  console.log('Real API: create project and experiment');
  await openProjectCreation(page, { base, projects: (await json('/projects')).items });
  const projectName = `Web UI verification ${new Date().toISOString()}`;
  await fill('名前', projectName);
  await fill('説明', 'ブラウザからの登録・保存・再読み込みを確認するローカル検証記録');
  await submit('作成');
  // 作ったProjectは概要で開く。実験はExperimentsの画面で作る。
  await page.waitForURL(/\/projects\/[^/]+\/overview$/);
  const projectId = (await json('/projects')).items.find(
    (project) => project.name === projectName,
  ).id;
  const projectBase = `${base}/projects/${projectId}`;
  await page.goto(`${projectBase}/experiments`);
  await page.getByRole('heading', { name: 'すべての実験', exact: true }).waitFor();
  await page.getByRole('button', { name: '実験を作成', exact: true }).click();
  await fill('名前', 'UI登録・起動検証');
  await submit('作成');
  await page.getByRole('heading', { name: 'UI登録・起動検証', exact: true }).waitFor();
  const experimentId = (await json(`/projects/${projectId}/experiments`)).items[0].id;
  await page.getByRole('button', { name: 'Runを作成', exact: true }).click();
  await fill('名前', 'UI artifact registration');
  await select('実行種別', 'processing');
  await submit('作成');
  await page.getByRole('heading', { name: 'UI artifact registration', exact: true }).waitFor();
  const [preparationRun] = await searchRuns(projectId);
  await page.getByRole('tab', { name: 'Artifacts', exact: true }).click();
  for (const [name, mimeType, content] of [
    ['points.csv', 'text/csv', 'x,y\n0,1\n1,3\n2,5\n'],
    ['weights.json', 'application/json', '{"slope":2,"intercept":1}'],
  ]) {
    await page.getByRole('button', { name: 'Artifactをアップロード', exact: true }).click();
    const uploadDialog = page.getByRole('dialog');
    await uploadOneFile(uploadDialog, { name, mimeType, buffer: Buffer.from(content) });
    await closeUploadDialog(uploadDialog);
    await page.getByRole('button', { name, exact: true }).waitFor();
  }
  const artifacts = (await json(`/projects/${projectId}/runs/${preparationRun.id}/artifacts`))
    .items;
  const pointsArtifact = artifacts.find((artifact) => artifact.path === 'points.csv');
  const weightsArtifact = artifacts.find((artifact) => artifact.path === 'weights.json');
  assert.ok(pointsArtifact.sha256.length === 64);

  console.log('Real API: code, model and dataset versions');
  await page.goto(`${projectBase}/codes`);
  await page.getByRole('button', { name: 'コードを登録', exact: true }).click();
  await fill('名前', 'UI linear training');
  await submit('登録');
  await page.getByRole('button', { name: 'バージョンを作成', exact: true }).click();
  await fill('バージョン', 'v1');
  await select('ソース形式', 'inline');
  await fill('ファイルのパス', 'main.py');
  await page.getByRole('dialog').getByRole('button', { name: 'ファイルを追加', exact: true }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'コードエディタ: main.py', exact: true }).focus();
  await page.keyboard.insertText('import json\npairs = [(0, 1), (1, 3), (2, 5)]\nprint(json.dumps({"mean_y": sum(y for _, y in pairs) / len(pairs)}))\n');
  await fill('実行コマンド', '["python3","main.py"]');
  await fill('対応モデル系列', 'ui-linear');
  for (const kind of ['学習', 'ファインチューニング'])
    await page
      .getByRole('dialog')
      .getByRole('group', { name: /対応する実行種別/ })
      .getByRole('checkbox', { name: kind, exact: true })
      .check();
  await submit();
  await page.getByRole('button', { name: 'v1', exact: true }).waitFor();
  const code = (await json(`/projects/${projectId}/codes`)).items[0];
  const codeVersion = (await json(`/projects/${projectId}/codes/${code.id}/versions`)).items[0];

  await page.goto(`${projectBase}/models`);
  await page.getByRole('button', { name: 'モデルを登録', exact: true }).click();
  await fill('名前', 'UI linear model');
  await fill('モデル系列', 'ui-linear');
  await submit('登録');
  await page.getByRole('button', { name: 'バージョンを作成', exact: true }).click();
  // 'バージョン'は'既定のコードバージョン'の一部でもあるので、accessible nameの完全一致で欄を選ぶ。
  await page.getByRole('dialog').getByRole('textbox', { name: 'バージョン', exact: true }).fill('v1');
  // 重みのArtifactはidを貼り付けて選ぶ。選んだファイルが検索欄に置き換わる。
  await page.getByRole('dialog').getByRole('searchbox', { name: '重みのArtifact' }).fill(weightsArtifact.id);
  await page.getByRole('dialog').getByRole('button', { name: '選び直す', exact: true }).waitFor();
  await submit('作成');
  // モデルの各バージョンは、それぞれのページへのリンクになっている。
  await page.getByRole('link', { name: 'v1', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Aliasを設定', exact: true }).click();
  await fill('Alias', 'verification');
  await submit();
  // aliasは、モデルの一覧のAlias列と、選んだモデルのaliasの両方に出る。
  await page.getByRole('cell', { name: 'verification', exact: true }).first().waitFor();
  const model = (await json(`/projects/${projectId}/models`)).items[0];
  const modelVersion = (await json(`/projects/${projectId}/models/${model.id}/versions`)).items[0];

  await page.goto(`${projectBase}/datasets`);
  await page.getByRole('button', { name: 'データセットを登録', exact: true }).click();
  await fill('名前', 'UI linear points');
  await fill('Namespace', 'verification');
  await submit('登録');
  await page.getByRole('button', { name: 'バージョンを作成', exact: true }).click();
  await page.getByRole('menuitem', { name: 'URIから作る', exact: true }).click();
  await fill('バージョン', 'v1');
  await fill('URI', `artifact://${pointsArtifact.id}`);
  await fill('Digest', `sha256:${pointsArtifact.sha256}`);
  await select('生成元Run', preparationRun.id);
  await submit('作成');
  await page.getByRole('button', { name: 'v1', exact: true }).waitFor();
  const dataset = (await json(`/projects/${projectId}/datasets`)).items[0];
  const datasetVersion = (await json(`/projects/${projectId}/datasets/${dataset.id}/versions`))
    .items[0];

  console.log('Real API: training launch, cancellation and retry');
  await page.goto(`${projectBase}/jobs`);
  const targets = (await json('/targets')).items;
  const localTarget = targets.find((target) => target.executor === 'local' && target.enabled);
  assert.ok(localTarget, 'The root-managed local executor is required for this verification');
  await page.getByRole('button', { name: 'ジョブを起動', exact: true }).click();
  await fill('Run名', 'UI training enqueue');
  await select('Experiments', experimentId);
  await select('実行種別', 'training');
  await select('モデルバージョン', modelVersion.id);
  await select('コードバージョン', codeVersion.id);
  // 入力データセットバージョンはチェックボックスで選ぶ（名前は「namespace/データセット / バージョン」）。
  await page
    .getByRole('dialog')
    .getByRole('group', { name: /入力データセットバージョン/ })
    .getByRole('checkbox', { name: 'verification/UI linear points / v1', exact: true })
    .check();
  await page.getByRole('dialog').getByRole('button', { name: '次へ', exact: true }).click();
  await select('コンピュータ', localTarget.id);
  await page.getByRole('dialog').getByRole('button', { name: '次へ', exact: true }).click();
  await submit('ジョブを起動');
  await page.getByRole('button', { name: '停止を要求', exact: true }).click();
  await submit('停止する');
  await page.getByRole('button', { name: '新しいRunで再実行', exact: true }).waitFor();
  await page.getByRole('button', { name: '新しいRunで再実行', exact: true }).click();
  await submit('再実行する');
  await page.getByRole('heading', { name: /UI training enqueue \(retry 2\)/ }).waitFor();
  const jobs = (await json(`/projects/${projectId}/jobs`)).items;
  assert.equal(jobs.length, 2);
  assert.notEqual(jobs[0].runId, jobs[1].runId);
  // チェックした入力データセットバージョンが、起動したRunとその再実行の入力になる。
  for (const job of jobs)
    assert.deepEqual(
      (await json(`/projects/${projectId}/runs/${job.runId}`)).inputDatasetVersionIds,
      [datasetVersion.id],
    );
  // 停止は選んだJobの詳細から。
  await page.goto(`${projectBase}/jobs`);
  await page.getByRole('button', { name: 'UI training enqueue (retry 2)', exact: true }).click();
  await page.getByRole('button', { name: '停止を要求', exact: true }).click();
  await submit('停止する');

  for (const [route, heading] of [
    ['lineage', 'Lineage'],
    ['compute', '使えるコンピュータ'],
    ['settings', 'プロジェクト設定'],
  ]) {
    await page.goto(`${projectBase}/${route}`);
    await page.getByRole('heading', { name: heading, exact: true }).waitFor();
  }
  await page.getByLabel('説明', { exact: true }).fill('ブラウザで保存したプロジェクト設定');
  await page.getByRole('button', { name: '保存', exact: true }).first().click();
  await page.getByText('プロジェクト設定を保存しました', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'このProject用のAPI tokenを発行', exact: true }).click();
  // 開発用のアプリには前の実行のtokenが残るので、この実行のtokenを名前で見分ける。
  const tokenName = `UI verification token ${new Date().toISOString()}`;
  await fill('名前', tokenName);
  await page.getByRole('dialog').getByRole('button', { name: '発行', exact: true }).click();
  await page.getByText(/API tokenは一度だけ表示/).waitFor();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '閉じる', exact: true })
    .last()
    .click();
  // 発行したtokenは、このProjectのtokenと自分のtokenの両方の一覧に出る。どちらで失効しても同じ。
  await page
    .getByRole('row')
    .filter({ hasText: tokenName })
    .getByRole('button', { name: `「${tokenName}」を失効`, exact: true })
    .first()
    .click();
  await submit('失効');
  // どちらの一覧からも消えるまで待つ（first()は、残りが1つでもあればそれを指す）。
  await page.getByText(tokenName, { exact: true }).first().waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByLabel('説明', { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel('説明', { exact: true }).inputValue(),
    'ブラウザで保存したプロジェクト設定',
  );
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: 'Real API browser integration passed',
      projectId,
      verified: [
        'project/experiment/run registration',
        'artifact streaming/upload/digest',
        'code/model/dataset versions',
        'alias',
        'input/output lineage',
        'training enqueue/cancel/retry',
        'members rendering',
        'token create/revoke',
        'settings persistence',
      ],
    }),
  );
} finally {
  await browser.close();
}
