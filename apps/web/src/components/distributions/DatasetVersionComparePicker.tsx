import type { DatasetVersion } from '@mmt/contracts';
import { DatasetVersionName } from '../DatasetVersionName';
import { DATASET_COMPARE_MAX_VERSIONS } from '../../lib/datasetDistributionRequests';
import type { RunNames } from '../../lib/datasetVersionLabel';
import { distributionsText, distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

/** 分布を並べて比べる、同じデータセットのほかのバージョン。DATASET_COMPARE_MAX_VERSIONSまで選べる。 */
export function DatasetVersionComparePicker({
  candidates,
  runNames,
  selectedIds,
  onChange,
}: {
  candidates: readonly DatasetVersion[];
  runNames: RunNames;
  selectedIds: readonly string[];
  onChange: (selectedIds: string[]) => void;
}) {
  useLocale();
  const isFull = selectedIds.length >= DATASET_COMPARE_MAX_VERSIONS;
  return (
    <fieldset className="dataset-compare-picker">
      <legend>
        {distributionsText.datasetCompareVersions}{' '}
        <small>{distributionsTextTemplates.datasetCompareSelected(selectedIds.length, DATASET_COMPARE_MAX_VERSIONS)}</small>
      </legend>
      {candidates.length ? (
        <div className="dataset-compare-options">
          {candidates.map((candidate) => {
            const checked = selectedIds.includes(candidate.id);
            return (
              <label key={candidate.id} className="checkbox-field">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && isFull}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...selectedIds, candidate.id]
                        : selectedIds.filter((id) => id !== candidate.id),
                    )
                  }
                />
                <DatasetVersionName name={candidate.version} runNames={runNames} />
              </label>
            );
          })}
        </div>
      ) : (
        <p className="muted">{distributionsText.datasetCompareNone}</p>
      )}
    </fieldset>
  );
}
