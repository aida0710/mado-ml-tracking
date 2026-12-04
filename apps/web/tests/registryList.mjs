// 一覧と詳細を切り替える画面（Datasets・Models・Code・Tasks・Jobs・コンピュータ）の操作。
// 何も開いていなければ一覧だけが出るので、詳細の操作を確かめる前に項目を開く。

/** 一覧の最初の項目を開き、詳細（一覧へ戻るボタン）が出るのを待つ。 */
export async function openFirstListItem(page) {
  await page.locator('.registry-list').locator('button.link-button').first().click();
  await page.locator('.registry-back').waitFor();
}

/** 詳細から一覧へ戻る。 */
export async function backToList(page) {
  await page.locator('.registry-back').click();
  await page.locator('.registry-back').waitFor({ state: 'detached' });
}
