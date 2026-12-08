import type { DatasetVersion } from '@mmt/contracts';
import { MAX_RECORDED_FILE_COUNT } from '@mmt/contracts';
import { datasetVersionStatisticsApi } from '../api/datasetVersionStatistics';
import { FormDialog } from '../components/FormDialog';
import {
  datasetVersionStatisticsFieldValues,
  datasetVersionStatisticsUpdate,
} from '../lib/datasetVersionStatisticsInput';
import type { FormField } from '../types/form';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * 登録済みのバージョンに記録した数（ファイル数・合計サイズ・長さの合計）を直す。'artifacts'の
 * バージョンの数はファイルの一覧から決まるので、長さの合計だけを出す。一覧つきの参照のバージョンの
 * 数を変えようとしたときは、APIの断りの文をそのまま出す。
 */
export function DatasetVersionStatisticsDialog({
  version,
  onClose,
  onSaved,
}: {
  version: DatasetVersion;
  onClose: () => void;
  onSaved: (version: DatasetVersion) => void;
}) {
  useLocale();
  const initial = datasetVersionStatisticsFieldValues(version);
  const countsEditable = version.contentKind === 'reference';
  const durationField: FormField = {
    name: 'durationHours',
    label: text.datasetDurationHours,
    type: 'number',
    min: 0,
    step: 'any',
    defaultValue: initial.durationHours,
  };
  const fields: FormField[] = countsEditable
    ? [
        {
          name: 'fileCount',
          label: text.datasetFileCount,
          type: 'number',
          min: 0,
          max: MAX_RECORDED_FILE_COUNT,
          defaultValue: initial.fileCount,
        },
        {
          name: 'totalSize',
          label: text.datasetTotalSizeBytes,
          type: 'number',
          min: 0,
          max: Number.MAX_SAFE_INTEGER,
          defaultValue: initial.totalSize,
        },
        durationField,
      ]
    : [durationField];
  return (
    <FormDialog
      title={text.datasetStatisticsEdit}
      description={countsEditable ? text.datasetStatisticsReferenceHint : text.datasetStatisticsArtifactsHint}
      fields={fields}
      onClose={onClose}
      onSaved={onSaved}
      onSubmit={async (values) => {
        const update = datasetVersionStatisticsUpdate(values, initial);
        // 何も書き換えていなければ、APIへ送らずにそのまま閉じる。
        if (Object.keys(update).length === 0) return version;
        return datasetVersionStatisticsApi.set(
          { projectId: version.projectId, datasetId: version.datasetId, versionId: version.id },
          update,
        );
      }}
    />
  );
}
