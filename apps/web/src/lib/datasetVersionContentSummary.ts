import type { DatasetVersion } from '@mmt/contracts';
import { text, textTemplates } from '../i18n/catalog';
import { formatBytes } from './format';
import { formatMediaDuration } from './mediaDuration';

// 表の1つのセルに、本体の種類と数を横に並べる区切り（Artifactのフォルダの行の「6件 · 125.6 KiB」と同じ）。
const SUMMARY_SEPARATOR = ' · ';

/**
 * バージョンの一覧の「本体」の列。'artifacts'はArtifactの件数と合計サイズ、参照は分かっている数だけを
 * 並べる。分からない数は出さない（「0 B」と読み違えないため）。長さの合計が分かればどちらにも足す。
 */
export function datasetVersionContentSummary(version: DatasetVersion): string {
  const parts = [
    version.contentKind === 'artifacts'
      ? textTemplates.datasetArtifactCount(version.fileCount ?? 0)
      : text.datasetContentReference,
    version.contentKind === 'reference' && version.fileCount !== null
      ? textTemplates.datasetFileCountValue(version.fileCount)
      : null,
    version.totalSize !== null ? formatBytes(version.totalSize) : null,
    version.durationSeconds !== null ? formatMediaDuration(version.durationSeconds) : null,
  ];
  return parts.filter((part) => part !== null).join(SUMMARY_SEPARATOR);
}
