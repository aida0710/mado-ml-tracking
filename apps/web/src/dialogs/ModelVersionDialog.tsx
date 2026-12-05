import type { Model, ModelVersion } from '@mmt/contracts';
import { useProject } from '../hooks/useProject';
import { useModelVersionForm } from '../hooks/useModelVersionForm';
import { ArtifactPickerField } from '../components/ArtifactPickerField';
import { CheckboxList } from '../components/CheckboxList';
import { DataCatalogUrlSuggestion } from '../components/DataCatalogUrlSuggestion';
import { Dialog } from '../components/Dialog';
import { ErrorNotice } from '../components/Feedback';
import { LabeledField } from '../components/LabeledField';
import { MissingCodeNotice } from '../components/MissingCodeNotice';
import { ArtifactUploadDialog } from './ArtifactUploadDialog';
import { StorageConnectionField } from '../components/StorageConnectionField';
import { parseArtifactReference } from '../lib/artifactReference';
import type { ArtifactChoicePreference } from '../lib/artifactChoiceOrder';
import { isLikelyModelWeights } from '../lib/modelWeightArtifacts';
import { acceptsStorageConnection } from '../lib/dataCatalogStorage';
import { buildCatalogOptions, withEmptyOption } from '../lib/catalogOptions';
import { explainMissingCodeCandidates } from '../lib/codeCandidateReason';
import { toggleValue } from '../lib/formValues';
import { formatDate } from '../lib/format';
import { getDefaultCodeCandidates } from '../lib/taskInput';
import { useLocale } from '../i18n/useLocale';
import { modelsTextTemplates } from '../i18n/models';
import { text } from '../i18n/catalog';

/**
 * `model`のバージョンを手で登録する。作業の順に、番号（空ならAPIが付ける）、それを作った学習Run、
 * そのRunのArtifactから選ぶ重み（またはProjectのものをidで貼り付けるか、アップロードする）、
 * そして親と、同じモデル系列の既定のコードを入れる。アップロードのダイアログはこのフォームの
 * 中ではなく、このダイアログと並べて置く。バージョンは変えられないので、アップロードを
 * 始めたり閉じたりしても、バージョンを保存してはいけない。
 */
export function ModelVersionDialog({
  model,
  onClose,
  onSaved,
}: {
  model: Model;
  onClose: () => void;
  onSaved: (version: ModelVersion) => void;
}) {
  useLocale();
  const { project } = useProject();
  const form = useModelVersionForm({ projectId: project.id, model });
  const { draft } = form;
  const catalog = form.catalog.value;
  const catalogOptions = catalog ? buildCatalogOptions(catalog) : null;
  const parentOptions =
    catalog && catalogOptions
      ? catalogOptions.models.filter(
          (option) =>
            catalog.modelVersions.find((version) => version.id === option.value)?.family ===
            model.family,
        )
      : [];
  const defaultCodeIds = new Set(
    getDefaultCodeCandidates(catalog?.codeVersions ?? [], model.family).map((code) => code.id),
  );
  const defaultCodeOptions =
    catalogOptions?.codes.filter((option) => defaultCodeIds.has(option.value)) ?? [];
  const missingCode =
    catalog && !defaultCodeOptions.length
      ? explainMissingCodeCandidates({ codeVersions: catalog.codeVersions, families: [model.family] })
      : null;
  const pastedWeightsUri = parseArtifactReference(draft.weightsUri);
  // 重みらしいファイルを先に出す。生成元Runを選ぶまでは、Projectのデータ（音声など）を並べない。
  const weightsPreference: ArtifactChoicePreference = {
    isPreferred: isLikelyModelWeights,
    onlyPreferredUntilSearch: draft.sourceRunId
      ? undefined
      : { emptyMessage: text.weightsArtifactNoneLikely },
  };
  const title = `${model.name} · ${text.newVersion}`;
  return (
    <>
      <Dialog title={title} onClose={onClose} dismissible={!form.pending}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.save().then((version) => {
              if (version) onSaved(version);
            });
          }}
        >
          <fieldset disabled={form.pending}>
            <LabeledField
              label={text.version}
              hint={
                model.nextVersion
                  ? modelsTextTemplates.versionAutoNumber(model.nextVersion)
                  : text.versionAutoNumberHint
              }
            >
              {(id, hintId) => (
                <input
                  id={id}
                  className="mono"
                  value={draft.version}
                  placeholder={model.nextVersion}
                  aria-describedby={hintId}
                  onChange={(event) => form.change({ version: event.target.value })}
                />
              )}
            </LabeledField>
            <LabeledField label={text.sourceRun} hint={text.sourceRunHint}>
              {(id, hintId) => (
                <select
                  id={id}
                  value={draft.sourceRunId}
                  aria-describedby={hintId}
                  disabled={form.sourceRuns.loading}
                  onChange={(event) => form.chooseSourceRun(event.target.value)}
                >
                  {withEmptyOption(
                    (form.sourceRuns.value ?? []).map((run) => ({
                      value: run.id,
                      label: modelsTextTemplates.sourceRunOption({
                        name: run.name,
                        kind: text[run.kind],
                        date: formatDate(run.createdAt),
                        status: text[run.status],
                      }),
                    })),
                  ).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </LabeledField>
            <ErrorNotice message={form.sourceRuns.error} retry={form.sourceRuns.reload} />
            <ArtifactPickerField
              label={text.modelVersionWeightsArtifact}
              hint={
                draft.sourceRunId ? text.weightsArtifactHintRun : text.weightsArtifactHintProject
              }
              projectId={project.id}
              runId={draft.sourceRunId || undefined}
              input={draft.weightsSearch}
              onInputChange={(weightsSearch) => form.change({ weightsSearch })}
              selected={draft.weightsArtifact}
              onSelect={(weightsArtifact) => form.change({ weightsArtifact })}
              onRequestUpload={form.openWeightsUpload}
              preference={weightsPreference}
            />
            <LabeledField label={text.weightsUri} hint={text.weightsUriHint}>
              {(id, hintId) => (
                <input
                  id={id}
                  className="mono"
                  value={draft.weightsUri}
                  aria-describedby={hintId}
                  onChange={(event) => form.change({ weightsUri: event.target.value })}
                />
              )}
            </LabeledField>
            <ErrorNotice message={form.dataCatalogError} retry={form.reloadDataCatalog} />
            <DataCatalogUrlSuggestion
              dataCatalog={form.dataCatalog}
              value={draft.weightsUri}
              onAccept={({ uri, storageConnectionId }) =>
                form.change({ weightsUri: uri, storageConnectionId })
              }
            />
            {acceptsStorageConnection(form.dataCatalog, draft.weightsUri) && (
              <StorageConnectionField
                storageConnections={form.dataCatalog.storageConnections}
                value={draft.storageConnectionId}
                onChange={(storageConnectionId) => form.change({ storageConnectionId })}
              />
            )}
            {pastedWeightsUri && !draft.weightsArtifact && (
              <p className="notice action-notice" role="status">
                <span>{text.weightsUriIsArtifact}</span>
                <button
                  type="button"
                  className="button small"
                  onClick={() => form.change({ weightsSearch: draft.weightsUri, weightsUri: '' })}
                >
                  {text.weightsUriUseAsArtifact}
                </button>
              </p>
            )}
            <ErrorNotice message={form.catalog.error} retry={form.catalog.reload} />
            {catalog ? (
              <>
                <CheckboxList
                  legend={text.parents}
                  options={parentOptions}
                  selected={draft.parentVersionIds}
                  onToggle={(versionId) =>
                    form.change({
                      parentVersionIds: toggleValue(draft.parentVersionIds, versionId),
                    })
                  }
                  empty={text.parentsEmpty}
                  hint={text.parentsHint}
                />
                <LabeledField label={text.defaultCode} hint={text.defaultCodeHint}>
                  {(id, hintId) => (
                    <select
                      id={id}
                      value={draft.defaultCodeVersionId}
                      aria-describedby={hintId}
                      onChange={(event) =>
                        form.change({ defaultCodeVersionId: event.target.value })
                      }
                    >
                      {withEmptyOption(defaultCodeOptions).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                </LabeledField>
                {missingCode && <MissingCodeNotice reason={missingCode} />}
              </>
            ) : (
              !form.catalog.error && <p className="muted">{text.loading}</p>
            )}
            <LabeledField label={text.metadata}>
              {(id) => (
                <textarea
                  id={id}
                  rows={4}
                  value={draft.metadata}
                  onChange={(event) => form.change({ metadata: event.target.value })}
                />
              )}
            </LabeledField>
          </fieldset>
          <ErrorNotice message={form.error} />
          <footer>
            <button type="button" className="button" onClick={onClose} disabled={form.pending}>
              {text.cancel}
            </button>
            <button className="button primary" disabled={form.pending}>
              {form.pending ? text.loading : text.create}
            </button>
          </footer>
        </form>
      </Dialog>
      {form.isUploadingWeights && (
        <ArtifactUploadDialog
          projectId={project.id}
          runId={null}
          onClose={form.closeWeightsUpload}
          onSaved={form.selectUploadedWeights}
        />
      )}
    </>
  );
}
