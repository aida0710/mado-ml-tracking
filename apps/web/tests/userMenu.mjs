// ブラウザ検査で、画面の右上のユーザーメニューを開く。

/**
 * ページが落ち着いてから（遅れて読み込む画面と一覧が届いてから）ユーザーメニューを開き、開いたメニューを返す。
 * 画面を移った直後に開くと、遅れて読み込む画面への切り替えで描き直され、開いたメニューが閉じることがあった。
 */
export async function openUserMenu(page) {
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'ユーザーメニュー', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'ユーザーメニュー', exact: true });
  await menu.getByRole('menuitem').first().waitFor();
  return menu;
}
