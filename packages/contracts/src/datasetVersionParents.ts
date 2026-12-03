import type { JsonObject } from './index.js';

/** 既存のバージョンに後から足した過去の由来。学習データの変更とは別に扱う。 */
export interface DatasetVersionParentAddition {
  id: string;
  projectId: string;
  datasetVersionId: string;
  parentDatasetVersionId: string;
  // 親のバージョンのProject。共有元のProjectのバージョンを親にしたときはprojectIdと違う。
  parentProjectId: string;
  // 親のバージョンの呼び名。共有元のProjectに入っていない人も、親が何かを読めるように添える。
  parentProjectName: string;
  parentDatasetNamespace: string;
  parentDatasetName: string;
  parentVersion: string;
  reason: string;
  evidence: JsonObject;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface DatasetVersionParentPage {
  registeredParentDatasetVersionIds: string[];
  parentDatasetVersionIds: string[];
  items: DatasetVersionParentAddition[];
}

export interface DatasetVersionParentCreate {
  parentDatasetVersionIds: string[];
  reason: string;
  evidence: JsonObject;
}
