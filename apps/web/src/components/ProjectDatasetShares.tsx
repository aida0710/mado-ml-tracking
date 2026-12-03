import { useId, useState } from 'react';
import type { Project, ProjectDatasetShare } from '@mmt/contracts';
import { useProject } from '../hooks/useProject';
import { useMutation } from '../hooks/useMutation';
import { useProjectDatasetShares } from '../hooks/useProjectDatasetShares';
import { ResponsiveTable } from './ResponsiveTable';
import { ErrorNotice, Resource } from './Feedback';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { formatDate } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { datasetSharesText } from '../i18n/datasetShares';

/**
 * このProjectのデータセットを共有した先と、このProjectへ共有している元。共有の追加と取り消しは
 * 共有元のProject adminだけができる。
 */
export function ProjectDatasetShares() {
  useLocale();
  const { project, projects, isProjectAdmin } = useProject();
  const { shares, share, unshare } = useProjectDatasetShares(project.id);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<ProjectDatasetShare | null>(null);
  const sharedWithIds = new Set(shares.value?.sharedWith.map((item) => item.sharedWithProjectId));
  const candidates = projects.filter(
    (candidate) => candidate.id !== project.id && !sharedWithIds.has(candidate.id),
  );
  return (
    <section className="settings-section">
      <div className="section-heading">
        <h2>{datasetSharesText.datasetShares}</h2>
        {isProjectAdmin && (
          <button className="button small" onClick={() => setAdding(true)}>
            {datasetSharesText.datasetShareAdd}
          </button>
        )}
      </div>
      <p className="muted">{datasetSharesText.datasetSharesDescription}</p>
      {!isProjectAdmin && <p className="muted">{datasetSharesText.datasetShareAdminOnly}</p>}
      <Resource query={shares}>
        {(value) => (
          <>
            <h3>{datasetSharesText.datasetSharedWith}</h3>
            <ShareTable
              items={value.sharedWith}
              projectName={(item) => item.sharedWithProjectName}
              onRemove={isProjectAdmin ? setRemoving : undefined}
            />
            <h3>{datasetSharesText.datasetSharedFrom}</h3>
            <ShareTable items={value.sharedFrom} projectName={(item) => item.projectName} />
          </>
        )}
      </Resource>
      {adding && (
        <ShareDialog
          candidates={candidates}
          onShare={share}
          onClose={() => setAdding(false)}
          onShared={() => {
            setAdding(false);
            shares.reload();
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={datasetSharesText.datasetShareRemove}
          message={datasetSharesText.datasetShareRemoveConfirm}
          confirmLabel={datasetSharesText.datasetShareRemove}
          destructive
          onClose={() => setRemoving(null)}
          onConfirm={() => unshare(removing.sharedWithProjectId)}
          onConfirmed={() => {
            setRemoving(null);
            shares.reload();
          }}
        />
      )}
    </section>
  );
}

function ShareTable({
  items,
  projectName,
  onRemove,
}: {
  items: ProjectDatasetShare[];
  projectName: (item: ProjectDatasetShare) => string;
  onRemove?: (item: ProjectDatasetShare) => void;
}) {
  useLocale();
  return (
    <ResponsiveTable
      rows={items}
      rowKey={(item) => `${item.projectId}:${item.sharedWithProjectId}`}
      empty={datasetSharesText.datasetSharesEmpty}
      columns={[
        { key: 'project', priority: 'primary', header: text.project, render: projectName },
        {
          key: 'createdAt',
          priority: 'secondary',
          header: datasetSharesText.datasetShareCreatedAt,
          render: (item) => formatDate(item.createdAt),
        },
        ...(onRemove
          ? [
              {
                key: 'actions',
                priority: 'secondary' as const,
                header: text.actions,
                render: (item: ProjectDatasetShare) => (
                  <button className="button small danger" onClick={() => onRemove(item)}>
                    {datasetSharesText.datasetShareRemove}
                  </button>
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

function ShareDialog({
  candidates,
  onShare,
  onShared,
  onClose,
}: {
  candidates: Project[];
  onShare: (sharedWithProjectId: string) => Promise<unknown>;
  onShared: () => void;
  onClose: () => void;
}) {
  useLocale();
  const selectId = useId();
  const [sharedWithProjectId, setSharedWithProjectId] = useState(candidates[0]?.id ?? '');
  const mutation = useMutation();
  return (
    <Dialog title={datasetSharesText.datasetShareAdd} onClose={onClose} dismissible={!mutation.pending}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void mutation
            .run(async () => {
              await onShare(sharedWithProjectId);
              return true;
            })
            .then((shared) => {
              if (shared) onShared();
            });
        }}
      >
        <fieldset disabled={mutation.pending}>
          {candidates.length > 0 ? (
            <div className="field">
              <label htmlFor={selectId}>{datasetSharesText.datasetShareProject}</label>
              <select
                id={selectId}
                value={sharedWithProjectId}
                onChange={(event) => setSharedWithProjectId(event.target.value)}
              >
                {candidates.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="muted">{datasetSharesText.datasetShareNoCandidates}</p>
          )}
        </fieldset>
        <ErrorNotice message={mutation.error} />
        <footer>
          <button type="button" className="button" onClick={onClose} disabled={mutation.pending}>
            {text.cancel}
          </button>
          <button className="button primary" disabled={mutation.pending || !sharedWithProjectId}>
            {mutation.pending ? text.loading : datasetSharesText.datasetShareAdd}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
