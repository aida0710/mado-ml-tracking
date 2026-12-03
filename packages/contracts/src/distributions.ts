import type { RunGroupBy } from './chartPanels.js';
import type { RunSearchRequest } from './runSearch.js';

// docs/api-contract.mdの「分布」で公開している上限。
/** メトリクスのキーと同じ長さまで。 */
export const DISTRIBUTION_KEY_MAX_LENGTH = 250;
export const DISTRIBUTION_LABEL_MAX_LENGTH = 200;
/** 軸の名前に添える短い単位（`hours`、`count`）。 */
export const DISTRIBUTION_UNIT_MAX_LENGTH = 32;
/** 言語（多くて200ほど）やクラスの数に足り、1つの記録をDBの1行に収められる数。 */
export const DISTRIBUTION_MAX_CATEGORIES = 1000;
export const DISTRIBUTION_MAX_BINS = 1000;
export const DISTRIBUTION_MAX_ITEMS_PER_REQUEST = 100;
/** `runIds`と`datasetVersionIds`の上限。`search`はメトリクスのグループと同じMAX_GROUPED_RUNS。 */
export const DISTRIBUTION_QUERY_MAX_SOURCES = 200;
/** 推移の折れ線の横幅で読み分けられるstepの数。 */
export const DISTRIBUTION_HISTORY_DEFAULT_STEPS = 200;
export const DISTRIBUTION_HISTORY_MAX_STEPS = 1000;
/** `combine`がsum/meanで`groupBy`が無いときの、全体で1つのグループのgroupKey。 */
export const DISTRIBUTION_GROUP_ALL = '(all)';

export type DistributionKind = 'categorical' | 'histogram';
/**
 * カテゴリの値の意味。`amount`（時間・件数など）は全体の内訳なので、足し合わせ・割合・
 * 「その他」へのまとめができる。`score`（言語ごとの誤り率など）はカテゴリごとの評価値で、
 * 足し合わせない。ヒストグラムの値は常に量。
 */
export type DistributionValueType = 'amount' | 'score';

export interface DistributionCategory {
  label: string;
  value: number;
}
/** ラベルの並びは記録した順を保つ。 */
export interface CategoricalDistributionContent {
  kind: 'categorical';
  valueType: DistributionValueType;
  categories: DistributionCategory[];
}
/**
 * 区間`[edges[i], edges[i+1])`ごとの値。最後の区間だけ上端を含む。`edges`は`values`より1つ多く、
 * 狭義単調増加。
 */
export interface HistogramDistributionContent {
  kind: 'histogram';
  edges: number[];
  values: number[];
}
export type DistributionContent = CategoricalDistributionContent | HistogramDistributionContent;

/** 記録の入力。`valueType`は省くと`amount`。値はすべて有限で0以上。 */
export type DistributionInput = (
  | (Omit<CategoricalDistributionContent, 'valueType'> & { valueType?: DistributionValueType })
  | HistogramDistributionContent
) & {
  key: string;
  unit?: string | null;
};
export type RunDistributionInput = DistributionInput & {
  /** 0以上の整数。1つのRunの同じkeyの同じstepには1つだけ記録できる。 */
  step: number;
  /** 記録した時刻。オフラインの後送りで元の時刻を保つ。省けばサーバーの時刻。 */
  timestamp?: string;
};
export interface RunDistributionCreateRequest {
  items: RunDistributionInput[];
}
export interface DatasetVersionDistributionCreateRequest {
  items: DistributionInput[];
}

export type DistributionSource =
  | { kind: 'run'; runId: string; step: number }
  | { kind: 'dataset_version'; datasetVersionId: string };

export type Distribution = DistributionContent & {
  id: string;
  projectId: string;
  key: string;
  unit: string | null;
  source: DistributionSource;
  /** Runは記録した時刻、DatasetVersionは付けた時刻。 */
  timestamp: string;
  createdAt: string;
};
export interface DistributionList {
  items: Distribution[];
}

/** `runIds`・`search`・`datasetVersionIds`のどれか1つを指定する。`search`には`limit`も`cursor`も付けない。 */
export interface DistributionSourceSelection {
  runIds?: string[];
  search?: Omit<RunSearchRequest, 'limit' | 'cursor'>;
  datasetVersionIds?: string[];
}

export interface DistributionKeySummary {
  key: string;
  kind: DistributionKind;
  /** 最新の記録の単位。 */
  unit: string | null;
  /** カテゴリなら最新の記録の値の意味。ヒストグラムはnull。画面は合計や割合を選べるかをこれで決める。 */
  valueType: DistributionValueType | null;
  /** そのkeyとkindを持つRun・DatasetVersionの数。 */
  sourceCount: number;
  /** Runのときは対象の中での最大のstep。DatasetVersionはnull。SDKが次のstepを決めるのに使う。 */
  maxStep: number | null;
}
export interface DistributionKeyList {
  items: DistributionKeySummary[];
}

/** `none`は対象ごと、`sum`と`mean`は対象（とグループ）をまとめる。 */
export type DistributionCombine = 'none' | 'sum' | 'mean';

export interface DistributionQueryRequest extends DistributionSourceSelection {
  key: string;
  /** Runだけ。省けば各Runのそのkeyの最新のstep。 */
  step?: number;
  combine: DistributionCombine;
  /** Runだけで、`combine`がsum/meanのときだけ。 */
  groupBy?: RunGroupBy;
}

/** `sourceCount`はそのラベルを記録した対象の数。合計は記録の無い対象を0として足し、平均は記録した対象だけで割る。 */
export interface CombinedDistributionCategory extends DistributionCategory {
  sourceCount: number;
}
export type CombinedDistributionContent =
  | { kind: 'categorical'; valueType: DistributionValueType; categories: CombinedDistributionCategory[] }
  | { kind: 'histogram'; edges: number[]; values: number[]; sourceCount: number };

/**
 * 結果から外した理由。`missing`は記録が無い、`kind_mismatch`と`value_type_mismatch`は最初に
 * 見つかった記録と種類か値の意味が違う、`edges_mismatch`はヒストグラムの区間がグループの最初の
 * 対象と違う（合計・平均のときだけ）。
 */
export type DistributionExclusionReason =
  | 'missing'
  | 'kind_mismatch'
  | 'value_type_mismatch'
  | 'edges_mismatch';

export interface DistributionQuerySource {
  sourceId: string;
  /** Runのstep。DatasetVersionはnull。 */
  step: number | null;
  timestamp: string;
  content: DistributionContent;
}
export interface DistributionQueryGroup {
  groupKey: string;
  label: string;
  /** 結果に入った対象。 */
  sourceIds: string[];
  content: CombinedDistributionContent;
}
export interface DistributionQueryResult {
  key: string;
  /** 最初に見つかった記録（要求の順）の種類。どの対象にも無ければnull。 */
  kind: DistributionKind | null;
  /** 最初に見つかった記録の単位。 */
  unit: string | null;
  /** 結果に入った記録に、最初の記録と違う単位がある。 */
  unitsDiffer: boolean;
  /** `combine`がnoneのとき。要求の順。それ以外は空。 */
  sources: DistributionQuerySource[];
  /** `combine`がsum/meanのとき。それ以外は空。 */
  groups: DistributionQueryGroup[];
  excluded: { sourceId: string; reason: DistributionExclusionReason }[];
}

export interface DistributionHistoryPoint {
  step: number;
  timestamp: string;
  content: DistributionContent;
}
/** 1つのRunの1つのkeyの記録をstep順に並べたもの。 */
export interface DistributionHistory {
  key: string;
  kind: DistributionKind | null;
  unit: string | null;
  points: DistributionHistoryPoint[];
  /** stepの数が`maxSteps`を超え、最初と最後を含めて等間隔に選んだ。 */
  sampled: boolean;
  totalSteps: number;
}
