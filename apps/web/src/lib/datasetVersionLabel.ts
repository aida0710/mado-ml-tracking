import type { DatasetVersion, Run } from '@mmt/contracts';
import { datasetsTextTemplates } from '../i18n/datasets';
import { shortRunId } from './format';

/** Runのidからその名前を引く表。読んでいないRun・見えないRunは入っていない。 */
export type RunNames = ReadonlyMap<string, string>;

/** 名前を読んでいないとき。 */
export const NO_RUN_NAMES: RunNames = new Map();

export function runNamesOf(runs: readonly Pick<Run, 'id' | 'name'>[]): RunNames {
  return new Map(runs.map((run) => [run.id, run.name]));
}

// SDKの例（python/examples/inference.py）は、Runの出力から作るバージョンを`run-<Run id>`と名付ける。
// 文の中（Lineageの「<データセット名> <バージョン>」など）にあるものも探せるよう、行の始まりと
// 終わりに縛らない。
const RUN_NAMED_VERSION = /\brun-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/gi;

/** `run-<Run id>`の形で名付けたバージョン名に入っている、Runのidすべて（重複なし、小文字）。 */
export function runIdsInVersionNames(versionNames: readonly string[]): string[] {
  const runIds = versionNames.flatMap((name) => [...name.matchAll(RUN_NAMED_VERSION)].map((match) => match[1]!));
  return [...new Set(runIds.map((runId) => runId.toLowerCase()))];
}

/**
 * 画面に出すバージョン名。`run-<Run id>`の部分は、Runの名前が分かれば「Run「<名前>」」に、
 * 分からなければidを先頭の区切りまでに縮める。保存した名前は変えないので、APIやSDKで指すときは
 * 元の名前（title属性などで見せる）を使う。
 */
export function displayDatasetVersionName(versionName: string, runNames: RunNames = NO_RUN_NAMES): string {
  return versionName.replace(RUN_NAMED_VERSION, (_, runId: string) => {
    const runName = runNames.get(runId.toLowerCase());
    return runName ? datasetsTextTemplates.datasetVersionOfRun(runName) : `run-${shortRunId(runId)}…`;
  });
}

type QualifiedVersion = Pick<DatasetVersion, 'namespace' | 'name' | 'version'>;

const withDatasetName = (version: QualifiedVersion, versionName: string) =>
  `${version.namespace}/${version.name} / ${versionName}`;

/** データセットの名前を付けたバージョン名。選択欄で複数のデータセットのバージョンを並べるときの形。 */
export function qualifiedDatasetVersionLabel(version: QualifiedVersion, runNames: RunNames = NO_RUN_NAMES): string {
  return withDatasetName(version, displayDatasetVersionName(version.version, runNames));
}

/**
 * `qualifiedDatasetVersionLabel`と同じ形で、バージョン名を保存したままにしたもの。来歴の図のように、
 * 項目を組み立ててから図に無いRunの名前を読み、あとで`displayDatasetVersionName`をかける所が使う。
 */
export function storedQualifiedDatasetVersionName(version: QualifiedVersion): string {
  return withDatasetName(version, version.version);
}

/**
 * 参照する場所でのデータセットのバージョンの呼び方。そのデータセットの中ではバージョンだけ、
 * 別のデータセットでは`namespace/name / version`（選択欄と同じ形）。
 */
export function datasetVersionLabel(
  version: DatasetVersion,
  shownDatasetId: string,
  runNames: RunNames = NO_RUN_NAMES,
): string {
  if (version.datasetId === shownDatasetId) return displayDatasetVersionName(version.version, runNames);
  return qualifiedDatasetVersionLabel(version, runNames);
}
