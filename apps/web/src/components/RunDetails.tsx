import type { ReactNode } from 'react';
import { RUN_NOTE_TAG, type Run } from '@mmt/contracts';
import { CodeVersionNameLink } from './CodeVersionNameLink';
import { DatasetVersionNameLinks } from './DatasetVersionNameLinks';
import { DetailsList, KeyValues } from './JsonDetails';
import { ModelVersionNameLink } from './ModelVersionNameLink';
import { RunDescriptionEditor } from './RunDescriptionEditor';
import { RunDownstream } from './RunDownstream';
import { RunNameLink } from './RunNameLink';
import { RunOutputModels } from './RunOutputModels';
import { CommentThread } from './comments/CommentThread';
import { RunWorkflowContext } from './workflows/RunWorkflowContext';
import { creatorName } from '../lib/creatorName';
import { formatDate } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * Runの［詳細］のタブ。説明、記録した項目、このRunから起動したRun、パラメータ・タグ・環境、コメント。
 * IDで持つ項目は名前（とバージョン）のリンクで出し、IDはリンクのtitleに残す。
 */
export function RunDetails({ run, canEdit }: { run: Run; canEdit: boolean }) {
  useLocale();
  const { projectId } = run;
  return (
    <div className="details-grid">
      <RunWorkflowContext run={run} canEdit={canEdit} />
      <RunDescriptionEditor projectId={projectId} run={run} />
      <section>
        <h2>{text.details}</h2>
        <DetailsList
          entries={[
            [text.created, formatDate(run.createdAt)],
            [text.user, <span title={run.createdBy}>{creatorName(run)}</span>],
            [
              text.modelVersion,
              run.modelVersionId ? (
                <ModelVersionNameLink projectId={projectId} versionId={run.modelVersionId} />
              ) : null,
            ],
            [
              text.codeVersion,
              run.codeVersionId ? (
                <CodeVersionNameLink projectId={projectId} codeVersionId={run.codeVersionId} />
              ) : null,
            ],
            [
              text.parentRun,
              run.parentRunId ? <RunNameLink projectId={projectId} runId={run.parentRunId} /> : null,
            ],
            [text.inputDatasets, datasetVersionLinks(projectId, run.inputDatasetVersionIds)],
            [text.outputModels, <RunOutputModels run={run} />],
            [text.outputDatasets, datasetVersionLinks(projectId, run.outputDatasetVersionIds)],
          ]}
        />
      </section>
      <RunDownstream projectId={projectId} runId={run.id} />
      <RecordedValues title={text.parameters} values={run.parameters} />
      <RecordedValues title={text.tags} values={tagsWithoutDescription(run.tags)} />
      <RecordedValues title={text.environment} values={run.environment} />
      <CommentThread projectId={projectId} targetType="run" targetId={run.id} />
    </div>
  );
}

// DetailsListは値がnullのときに「—」を出す。空の一覧も同じに見せる。
function datasetVersionLinks(projectId: string, versionIds: readonly string[]): ReactNode {
  return versionIds.length ? <DatasetVersionNameLinks projectId={projectId} versionIds={versionIds} /> : null;
}

/** パラメータ・タグ・環境の節。何も無ければ見出しの下を空けず、記録が無いと書く。 */
function RecordedValues({ title, values }: { title: string; values: Record<string, unknown> }) {
  useLocale();
  return (
    <section>
      <h2>{title}</h2>
      {Object.keys(values).length ? (
        <KeyValues values={values} />
      ) : (
        <p className="muted">{text.runValuesNotRecorded}</p>
      )}
    </section>
  );
}

// 説明は上にMarkdownで出すので、タグとしても出すと加工しない1行で繰り返してしまう。
function tagsWithoutDescription(tags: Record<string, string>): Record<string, string> {
  const { [RUN_NOTE_TAG]: _description, ...rest } = tags;
  return rest;
}
