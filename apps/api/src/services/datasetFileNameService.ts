import { MAX_FILE_NAME_LOOKUP_MATCHES, type DatasetFileNameMatches } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import type { Database } from '../db/database.js';
import { findDatasetFilesByName } from '../repositories/projectDatasetShareRepository.js';
import { requireProject } from './accessService.js';

/**
 * ファイルの名前から、そのファイルを持つ参照のバージョンを探す。別の場所へ写したり変換したり
 * したデータの元を、名前が同じことで見つけるのに使う。共有元のProjectのバージョンも探す。
 */
export class DatasetFileNameService {
  constructor(private readonly database: Database) {}

  async find(
    principal: Principal,
    lookup: { projectId: string; fileNames: string[] },
  ): Promise<DatasetFileNameMatches> {
    await requireProject(this.database, principal, {
      projectId: lookup.projectId,
      role: 'viewer',
      scope: 'read',
    });
    const matches = await findDatasetFilesByName(this.database, {
      projectId: lookup.projectId,
      fileNames: [...new Set(lookup.fileNames)],
      limit: MAX_FILE_NAME_LOOKUP_MATCHES,
    });
    return {
      items: matches.slice(0, MAX_FILE_NAME_LOOKUP_MATCHES),
      truncated: matches.length > MAX_FILE_NAME_LOOKUP_MATCHES,
    };
  }
}
