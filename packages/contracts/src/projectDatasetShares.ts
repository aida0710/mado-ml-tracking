/**
 * Projectのデータセットの共有。共有元（projectId）の管理者が、共有先（sharedWithProjectId）で
 * 動く人とtokenに、共有元のバージョンをファイルの名前で探すことと、あとから足す親にすることを
 * 許す。共有先の来歴の画面には、親にした共有元のバージョンが出る。
 */
export interface ProjectDatasetShare {
  projectId: string;
  projectName: string;
  sharedWithProjectId: string;
  sharedWithProjectName: string;
  createdBy: string;
  createdAt: string;
}

/** GET /projects/:p/dataset-shares。sharedWithはこのProjectが共有した先、sharedFromは共有された元。 */
export interface ProjectDatasetShares {
  sharedWith: ProjectDatasetShare[];
  sharedFrom: ProjectDatasetShare[];
}

/** 1回のファイルの名前での検索に渡せる名前の数。 */
export const MAX_FILE_NAME_LOOKUP_NAMES = 1000;
/** 1回の検索が返す行の上限。同じ名前のファイルを持つバージョンが多いときはtruncatedになる。 */
export const MAX_FILE_NAME_LOOKUP_MATCHES = 10_000;

/** POST /projects/:p/dataset-versions/files-by-name の1件。 */
export interface DatasetFileNameMatch {
  fileName: string;
  path: string;
  uri: string | null;
  projectId: string;
  datasetId: string;
  datasetNamespace: string;
  datasetName: string;
  datasetVersionId: string;
  version: string;
}

export interface DatasetFileNameLookup {
  fileNames: string[];
}

export interface DatasetFileNameMatches {
  items: DatasetFileNameMatch[];
  truncated: boolean;
}

/**
 * 1回の置き場所での検索が返す行の上限。置き場所を含むバージョンは、入れ子のprefixの数だけで、
 * ふつうは数件。上限を超えるのは同じuriのバージョンが多いときで、新しいものから返す。
 */
export const MAX_LOCATION_LOOKUP_MATCHES = 100;

/** POST /projects/:p/dataset-versions/by-location の本文。uriはファイルかフォルダの置き場所。 */
export interface DatasetVersionLocationLookup {
  uri: string;
}

/**
 * POST /projects/:p/dataset-versions/by-location の1件。置き場所を含む参照のバージョン（uriが同じか、
 * `/`で終わるuriの下にある）のうち、ファイルの一覧を持たないもの。あとから足す親
 * （POST .../versions/:v/parents）に使う。一覧を持つバージョンは files-by-name で探す。
 */
export interface DatasetVersionLocationMatch {
  projectId: string;
  projectName: string;
  datasetId: string;
  datasetNamespace: string;
  datasetName: string;
  datasetVersionId: string;
  version: string;
  uri: string;
  createdAt: string;
}

/** 並びはuriの長い順（置き場所に近いもの）、同じ長さなら新しい順。 */
export interface DatasetVersionLocationMatches {
  items: DatasetVersionLocationMatch[];
  truncated: boolean;
}
