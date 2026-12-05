// 設定の画面の案内をブラウザで確かめる（修正計画2026-10-11、3段目のsettings）。分離したモックの
// API（tests/browserApi.mjs）を使う: 通知先の無い通知ルールと通知先の変数名、認証情報を保存できない
// 状態のmado S3 Data Catalogとの接続、Projectの設定、全体設定からの戻り方とそこでのベル、全体管理者
// でない人が開いた全体管理の画面へのリンク、アーカイブしたProjectのURL。
// 先にMMT_WEB_URLでViteを起動しておく。MMT_SCREENSHOT_DIRを設定すると、そこへスクリーンショットを保存する。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createBrowserApi } from './browserApi.mjs';
import { openUserMenu } from './userMenu.mjs';

const modulePath = process.env.MMT_PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set MMT_PLAYWRIGHT_MODULE to an installed Playwright index.mjs');
const { chromium } = await import(pathToFileURL(modulePath).href);
const base = process.env.MMT_WEB_URL ?? 'http://127.0.0.1:5182';
const screenshotDirectory = process.env.MMT_SCREENSHOT_DIR;
if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
const WIDE = { width: 1440, height: 900 };
const NARROW = { width: 390, height: 844 };
const ARCHIVED_PROJECT_ID = '00000000-0000-4000-8000-00000000d001';

/** 共有のモックのAPIに、未解決のアラート2件と、本人のアーカイブ済みのProjectを足したもの。 */
function createGuidanceApi() {
  const api = createBrowserApi();
  api.state.loggedIn = true;
  const { project } = api.state;
  const alert = (id, workerId) => ({
    id,
    projectId: project.id,
    kind: 'worker.offline',
    subjectId: `token:${workerId}`,
    openedAt: '2026-10-11T05:00:00Z',
    resolvedAt: null,
    resolution: null,
    detail: { workerId, hostname: 'gpu-node-01.example.invalid' },
  });
  const alerts = [
    alert('00000000-0000-4000-8000-00000000e001', 'gpu-a'),
    alert('00000000-0000-4000-8000-00000000e002', 'gpu-b'),
  ];
  async function route(route) {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const reply = (payload, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) });
    if (path === '/operations-alerts') return reply({ items: alerts });
    if (path === `/projects/${ARCHIVED_PROJECT_ID}`)
      return reply(
        {
          error:
            'このProjectはアーカイブされています。全体管理者が全体管理の「プロジェクト」から元に戻せます',
          code: 'project_archived',
        },
        404,
      );
    return api.route(route);
  }
  return { api, route };
}

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox'],
  ...(process.env.MMT_CHROMIUM_PATH ? { executablePath: process.env.MMT_CHROMIUM_PATH } : {}),
});
const pageErrors = [];
async function openPage({ guidance, viewport = WIDE }) {
  const context = await browser.newContext({ viewport, locale: 'ja-JP' });
  await context.route((url) => url.pathname.startsWith('/api/'), guidance.route);
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const screenshot = async (name, options = {}) => {
    if (screenshotDirectory)
      await page.screenshot({ path: `${screenshotDirectory}/${name}.png`, ...options });
  };
  return { context, page, screenshot };
}

try {
  {
    console.log('Settings: contents, notification rules need a channel, channel variable names');
    const guidance = createGuidanceApi();
    const { context, page, screenshot } = await openPage({ guidance });
    const projectId = guidance.api.state.project.id;
    const auditRequests = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('/audit-events')) auditRequests.push(request.url());
    });
    await page.goto(`${base}/projects/${projectId}/settings`);
    const contents = page.getByRole('navigation', { name: 'プロジェクト設定の目次' });
    await contents.waitFor();
    assert.deepEqual(await contents.getByRole('link').allTextContents(), [
      'プロジェクト',
      'Artifactの使用量',
      'Members',
      'Authentik group',
      'Service Accounts',
      '自分のAPI token',
      'SDKから接続',
      'S3のストレージ接続',
      'データセットの共有',
      '通知',
      '監査ログ',
      'プロジェクトをアーカイブ',
    ]);
    // 項目は組の見出しの下に並び、見出しはリンクにしない。組の並びにはその見出しで名前が付く。
    assert.deepEqual(await contents.locator('.page-sections-group-label').allTextContents(), [
      '基本',
      'アクセス',
      '接続',
      '運用',
    ]);
    assert.deepEqual(
      await contents.getByRole('list', { name: 'アクセス', exact: true }).getByRole('link').allTextContents(),
      ['Members', 'Authentik group', 'Service Accounts', '自分のAPI token'],
    );
    // ページの節も目次と同じ並び。
    assert.deepEqual(
      await page.locator('.page-section-anchor').evaluateAll((sections) => sections.map((section) => section.id)),
      await contents
        .getByRole('link')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href').slice(1))),
    );
    // 目次で選んだ節を、今読んでいる節として示す。ページの終わりの短い節も同じ。
    for (const name of await contents.getByRole('link').allTextContents()) {
      const link = contents.getByRole('link', { name, exact: true });
      await link.click();
      await link.and(contents.locator('[aria-current="location"]')).waitFor();
    }
    // 監査ログは畳んであり、開くまで読まない。
    const auditToggle = page.getByText('監査ログを表示', { exact: true });
    await auditToggle.waitFor();
    assert.equal(auditRequests.length, 0, 'The folded audit log is not read');
    await auditToggle.click();
    await page.getByText('監査ログはまだありません', { exact: true }).waitFor();
    assert.equal(auditRequests.length, 1);
    await contents.getByRole('link', { name: '通知', exact: true }).click();
    await page.waitForURL(/#settings-notifications$/);
    const createRule = page.getByRole('button', { name: '通知ルールを作成', exact: true });
    await createRule.waitFor();
    assert.equal(await createRule.isDisabled(), true, 'A rule cannot be made without a channel');
    // モックの利用者は全体管理者なので、上のボタンへ案内される。
    await page.getByText('先に上の［通知先を追加］で通知先を作成してください。').waitFor();
    await screenshot('01-notifications-without-channel');

    await page.getByRole('button', { name: '通知先を追加', exact: true }).click();
    const channelDialog = page.getByRole('dialog', { name: '通知先を追加' });
    const urlEnv = channelDialog.getByRole('combobox', { name: /URLを参照する環境変数名/ });
    await urlEnv.click();
    await channelDialog.getByRole('option', { name: 'MMT_NOTIFICATION_SLACK_URL' }).click();
    assert.equal(await urlEnv.inputValue(), 'MMT_NOTIFICATION_SLACK_URL');
    assert.equal(await channelDialog.getByText(/がありません。このままでも保存できます/).count(), 0);
    await urlEnv.fill('MMT_NOTIFICATION_TYPO_URL');
    await channelDialog
      .getByText('API serverに MMT_NOTIFICATION_TYPO_URL がありません', { exact: false })
      .waitFor();
    await screenshot('02-channel-variable-missing');
    await channelDialog.getByRole('button', { name: 'キャンセル', exact: true }).click();
    await context.close();
  }

  {
    console.log('Notification rules: a rule is changed in the same form it was created with');
    const guidance = createGuidanceApi();
    const { api } = guidance;
    const projectId = api.state.project.id;
    const now = '2026-10-11T05:00:00Z';
    const channel = (id, name, settings) => ({
      id,
      projectId: null,
      kind: 'slack_webhook',
      name,
      urlEnv: 'MMT_NOTIFICATION_SLACK_URL',
      secretEnv: null,
      recipients: [],
      enabled: true,
      configured: true,
      createdBy: api.state.user.id,
      createdAt: now,
      updatedAt: now,
      ...settings,
    });
    const channels = [
      channel('00000000-0000-4000-8000-00000000c001', 'ml-alerts'),
      // API serverに送信設定が無い。有効でも届かない。
      channel('00000000-0000-4000-8000-00000000c002', 'ops-alerts', { configured: false }),
    ];
    const rule = {
      id: '00000000-0000-4000-8000-00000000c101',
      projectId,
      channelId: channels[0].id,
      eventTypes: ['run.failed'],
      filter: { runKinds: ['training'] },
      enabled: true,
      createdBy: api.state.user.id,
      createdAt: now,
    };
    const patches = [];
    const route = async (intercepted) => {
      const request = intercepted.request();
      const path = new URL(request.url()).pathname.replace(/^\/api/, '');
      const reply = (payload) =>
        intercepted.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
      if (path === `/projects/${projectId}/notification-channels`) return reply({ items: channels });
      if (path === `/projects/${projectId}/notification-rules`) return reply({ items: [rule] });
      if (path === `/projects/${projectId}/notification-rules/${rule.id}` && request.method() === 'PATCH') {
        const patch = request.postDataJSON();
        patches.push(patch);
        Object.assign(rule, patch);
        return reply(rule);
      }
      return guidance.route(intercepted);
    };
    const { context, page, screenshot } = await openPage({ guidance: { api, route } });
    await page.goto(`${base}/projects/${projectId}/settings#settings-notifications`);
    await page.getByRole('button', { name: '「ml-alerts」への通知ルールを変更', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '通知ルールを変更' });
    // 今の設定が入った状態で開く。
    assert.equal(await dialog.getByRole('checkbox', { name: 'Runの失敗' }).isChecked(), true);
    assert.equal(await dialog.getByRole('checkbox', { name: '学習', exact: true }).isChecked(), true);
    await dialog.getByRole('combobox', { name: /通知先/ }).selectOption(channels[1].id);
    await dialog.getByRole('checkbox', { name: 'Runの完了' }).check();
    await dialog.getByRole('checkbox', { name: '学習', exact: true }).uncheck();
    await screenshot('03-notification-rule-edit');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    // 条件を外すと、filterは{}で送り、前の条件を残さない。
    assert.deepEqual(patches, [
      { channelId: channels[1].id, eventTypes: ['run.failed', 'run.finished'], filter: {} },
    ]);
    await page.getByRole('button', { name: '「ops-alerts」への通知ルールを無効にする', exact: true }).waitFor();
    // 有効でも送れない通知先と、それを使うルールは「有効」と出さない。
    const notifications = page.locator('#settings-notifications');
    const channelRow = notifications.getByRole('row').filter({ hasText: 'ops-alerts' }).first();
    await channelRow.getByText('送信不可', { exact: true }).waitFor();
    assert.equal(await channelRow.getByText('有効', { exact: true }).count(), 0);
    // 通知先の行のボタンは、読み上げではどの通知先のものかを名前で示す。
    await channelRow.getByRole('button', { name: '通知先「ops-alerts」を変更', exact: true }).waitFor();
    await channelRow.getByRole('button', { name: '通知先「ops-alerts」へテスト送信', exact: true }).waitFor();
    const ruleTable = notifications.locator('table').filter({ hasText: '通知するイベント' });
    await ruleTable.getByText('通知先に送信設定がありません', { exact: true }).waitFor();
    await screenshot('03b-notification-unsendable');
    await context.close();
  }

  {
    console.log('全体設定: the bell counts every Project, and leads back to the Jobs it came from');
    const guidance = createGuidanceApi();
    const projectId = guidance.api.state.project.id;
    const { context, page, screenshot } = await openPage({ guidance });
    await page.goto(`${base}/projects/${projectId}/jobs`);
    await page.getByRole('heading', { name: 'Jobs', exact: true }).waitFor();
    await openUserMenu(page);
    await page.getByRole('menuitem', { name: '全体設定', exact: true }).click();
    await page.waitForURL(`${base}/settings/account`);
    // アカウントの画面を読み込むまではProjectの画面が残る。そこのベルは開く対象ではない。
    await page.getByRole('heading', { name: 'アカウント', exact: true, level: 1 }).waitFor();
    const bell = page.getByRole('button', { name: '運用アラート 2件' });
    await bell.click();
    const popover = page.getByRole('dialog', { name: '運用アラート 2件' });
    // Projectの名前は一覧を開いたときに読み込む。
    await popover.getByText(guidance.api.state.project.name).first().waitFor();
    await screenshot('04-settings-bell-and-way-back');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: `「${guidance.api.state.project.name}」に戻る` }).click();
    await page.waitForURL(`${base}/projects/${projectId}/jobs`);
    await context.close();
  }

  {
    console.log('全体管理: a link to it for someone else explains the account shown instead');
    const guidance = createGuidanceApi();
    guidance.api.state.user.isAdmin = false;
    const { context, page, screenshot } = await openPage({ guidance, viewport: NARROW });
    await page.goto(`${base}/settings/users`);
    await page.waitForURL(`${base}/settings/account`);
    await page.getByText('開こうとした画面は全体管理者だけが使えます', { exact: false }).waitFor();
    await screenshot('05-admin-only-redirect-mobile');
    await context.close();
  }

  {
    console.log('Archive: an archived Project\'s URL says so instead of "missing or not shared"');
    const guidance = createGuidanceApi();
    const { context, page, screenshot } = await openPage({ guidance });
    await page.goto(`${base}/projects/${ARCHIVED_PROJECT_ID}/experiments`);
    await page.getByText('このプロジェクトはアーカイブされています', { exact: false }).waitFor();
    assert.equal(await page.getByText('存在しないか、参加していないため開けません').count(), 0);
    await screenshot('06-archived-project-url');
    await context.close();
  }

  assert.deepEqual(pageErrors, []);
  console.log('Settings guidance browser checks passed.');
} finally {
  await browser.close();
}
