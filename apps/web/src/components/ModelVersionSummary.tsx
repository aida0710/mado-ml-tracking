import { Link } from 'react-router-dom';
import type { ModelVersionDetail, Run } from '@mmt/contracts';
import { CodeVersionNameLink } from './CodeVersionNameLink';
import { DetailsList } from './JsonDetails';
import { ModelVersionArtifactLink } from './ModelVersionArtifactLink';
import { ModelVersionNameLink } from './ModelVersionNameLink';
import { StatusBadge } from './StatusBadge';
import { getModelTrainingSourceRunId } from '../lib/modelTrainingSource';
import { formatDate } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { StorageUri } from './StorageUri';
import { useDataCatalogReference } from '../hooks/useDataCatalogReference';

/** バージョンの素性と出どころ。来歴の帯はModelVersionLineageが続けて出す。 */
export function ModelVersionSummary({
  projectId,
  detail,
  sourceRun,
}: {
  projectId: string;
  detail: ModelVersionDetail;
  sourceRun: Run | undefined;
}) {
  useLocale();
  const { model, version, aliases } = detail;
  const { reference: dataCatalog } = useDataCatalogReference(projectId);
  const sourceRunId = getModelTrainingSourceRunId(version);
  const base = `/projects/${projectId}`;
  return (
    <section className="model-version-section" aria-label={text.modelVersionSummary}>
      <h2>{text.modelVersionSummary}</h2>
      <div className="model-version-summary">
        <DetailsList
          entries={[
            [
              text.modelVersionModel,
              <Link to={`${base}/models?version=${version.id}`}>{model.name}</Link>,
            ],
            [text.family, <span className="mono">{version.family}</span>],
            [
              text.modelVersionAliases,
              aliases.length ? (
                <span className="model-version-aliases">
                  {aliases.map((alias) => (
                    <span key={alias} className="model-version-alias mono">
                      {alias}
                    </span>
                  ))}
                </span>
              ) : (
                '—'
              ),
            ],
            [
              text.sourceRun,
              sourceRunId ? (
                <span>
                  <Link className="mono" to={`${base}/runs/${sourceRunId}`}>
                    {sourceRun?.name ?? sourceRunId}
                  </Link>{' '}
                  {sourceRun && <StatusBadge status={sourceRun.status} />}
                </span>
              ) : (
                '—'
              ),
            ],
            [
              text.parents,
              version.parentModelVersionIds.length
                ? version.parentModelVersionIds.map((id) => (
                    <ModelVersionNameLink key={id} projectId={projectId} versionId={id} />
                  ))
                : '—',
            ],
            [
              text.weightsUri,
              version.weightsUri ? (
                <StorageUri
                  uri={version.weightsUri}
                  storageConnectionId={version.dataCatalogStorageConnectionId}
                  dataCatalog={dataCatalog}
                />
              ) : (
                '—'
              ),
            ],
            [
              text.modelVersionWeightsArtifact,
              <ModelVersionArtifactLink projectId={projectId} version={version} />,
            ],
            [
              text.defaultCode,
              version.defaultCodeVersionId ? (
                <CodeVersionNameLink
                  projectId={projectId}
                  codeVersionId={version.defaultCodeVersionId}
                />
              ) : (
                '—'
              ),
            ],
            [text.created, formatDate(version.createdAt)],
          ]}
        />
      </div>
    </section>
  );
}
