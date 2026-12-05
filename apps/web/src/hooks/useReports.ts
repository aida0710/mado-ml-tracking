import { reportsApi } from '../api/reports';
import { useCursorPages } from './useCursorPages';

/**
 * Projectのレポートを更新の新しい順にページごとに読む。アーカイブしたものは求めたときだけ。
 * `search`を渡すと、タイトルにその文字を含むものだけにする。
 */
export function useReportList(
  projectId: string,
  { includeArchived, search }: { includeArchived: boolean; search: string },
) {
  return useCursorPages(`${projectId}:reports:${includeArchived}:${search}`, (cursor, signal) =>
    reportsApi.list(projectId, { includeArchived, search: search || undefined, cursor, signal }),
  );
}
