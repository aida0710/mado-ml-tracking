import { MAX_LOCATION_LOOKUP_MATCHES, type DatasetVersionLocationMatches } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import type { Database } from '../db/database.js';
import { findDatasetVersionsByLocation } from '../repositories/projectDatasetShareRepository.js';
import { requireProject } from './accessService.js';

/**
 * ファイルかフォルダの置き場所から、それを含む参照のバージョンを探す。処理の入力・出力を置き場所で
 * 登録しておき、その中のデータから作ったバージョンに、あとから親を足すのに使う。共有元のProjectの
 * バージョンも探す。ファイルの一覧を持つバージョンは探さない。同じフォルダに日ごとの一覧が並ぶと、
 * 置き場所だけではどれの中身か決まらないので、ファイルの名前で探す（files-by-name）。
 */
export class DatasetVersionLocationService {
  constructor(private readonly database: Database) {}

  async find(
    principal: Principal,
    lookup: { projectId: string; uri: string },
  ): Promise<DatasetVersionLocationMatches> {
    await requireProject(this.database, principal, {
      projectId: lookup.projectId,
      role: 'viewer',
      scope: 'read',
    });
    const matches = await findDatasetVersionsByLocation(this.database, {
      projectId: lookup.projectId,
      uri: lookup.uri,
      limit: MAX_LOCATION_LOOKUP_MATCHES,
    });
    return {
      items: matches.slice(0, MAX_LOCATION_LOOKUP_MATCHES),
      truncated: matches.length > MAX_LOCATION_LOOKUP_MATCHES,
    };
  }
}
