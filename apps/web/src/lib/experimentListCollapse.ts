// 広い画面でExperimentsの一覧を畳んだかどうか。表の幅を取りたい利用者が、開くたびに畳み直さずに
// 済むよう、このブラウザに覚える。このアプリのキーは"mmt."で始める。
const EXPERIMENT_LIST_COLLAPSED_STORAGE_KEY = 'mmt.experiments.listCollapsed';
const COLLAPSED = 'true';

export function readIsExperimentListCollapsed(): boolean {
  try {
    return localStorage.getItem(EXPERIMENT_LIST_COLLAPSED_STORAGE_KEY) === COLLAPSED;
  } catch {
    // ストレージが使えないときは、既定どおり開いた一覧で始める。
    return false;
  }
}

export function rememberIsExperimentListCollapsed(isCollapsed: boolean): void {
  try {
    if (isCollapsed) localStorage.setItem(EXPERIMENT_LIST_COLLAPSED_STORAGE_KEY, COLLAPSED);
    else localStorage.removeItem(EXPERIMENT_LIST_COLLAPSED_STORAGE_KEY);
  } catch {
    /* 覚えておくのは便利のためで、無くても一覧は開け閉めできる。 */
  }
}
