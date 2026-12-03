import type { RunStatus } from './index.js';

/**
 * OpenLineageの受け口: POST /projects/:p/openlineage/api/v1/lineage。OpenLineageのクライアントは
 * `<url>/api/v1/lineage`へ送るので、Projectの`.../openlineage/`をurlにすれば既定のまま使える。
 */

// 1つのイベントの入力と出力のそれぞれの上限。1つのトランザクションでバージョンを作るので、
// 大きすぎるイベントはロックを長く持つ。日ごとのデータセットを1つずつ送る使い方には十分。
export const OPENLINEAGE_MAX_DATASETS_PER_EVENT = 100;

/** 受け取ったイベントを当てた結果。同じイベントを送り直しても同じ結果を返す。 */
export interface OpenLineageIngestResult {
  runId: string;
  // このイベントでRunを作ったならtrue。
  runCreated: boolean;
  runStatus: RunStatus;
  inputDatasetVersionIds: string[];
  // このイベントの出力に当たるバージョン（作ったものと、前の送信で作ってあったもの）。
  outputDatasetVersionIds: string[];
}
