import { Link } from 'react-router-dom';
import type { Artifact, Run } from '@mmt/contracts';
import { trackingApi } from '../api/tracking';
import { CodeVersionNameLink } from './CodeVersionNameLink';
import { Empty } from './Feedback';
import { DetailsList, JsonDetails } from './JsonDetails';
import { formatCommandLine } from '../lib/commandLine';
import { useLocale } from '../i18n/useLocale';
import { runtimeLabels } from '../i18n/runtime';
import { text } from '../i18n/catalog';
import { codeSourceText } from '../i18n/codeSource';

// これらの予約されたパスは、コマンドを動かす前にworkerが取る、変わらないソースの写し。
const SOURCE_SNAPSHOT_PATHS = ['.mmt/source.zip', '.mmt/source-manifest.json'];

// 呼び出し側がTaskの名前を知っていれば（JobsのJobの行）、Taskのidの代わりにtaskNameを表示する。
// 知らなければidのまま出す。
export function RunExecutionSnapshot({ run, artifacts, taskName }: {
  run: Run; artifacts?: Artifact[]; taskName?: string | null;
}) {
  useLocale();
  const base = `/projects/${run.projectId}`;
  const snapshot = run.executionSnapshot;
  const snapshotArtifacts = artifacts?.filter((artifact) => SOURCE_SNAPSHOT_PATHS.includes(artifact.path));
  // スナップショットはコードバージョンから起動したRunだけが持つ。無いRunに「—」だけの表を並べない。
  if (!snapshot) return <section className="execution-snapshot" data-testid="run-execution-snapshot">
    <h2>{text.executionSnapshot}</h2>
    <Empty>{text.snapshotUnavailable}</Empty>
  </section>;
  return <section className="execution-snapshot" data-testid="run-execution-snapshot">
    <h2>{text.executionSnapshot}</h2>
    <DetailsList entries={[
      [text.task, run.taskId ? <Link to={`${base}/tasks?id=${run.taskId}`} title={run.taskId}>{taskName ?? run.taskId}</Link> : null],
      [text.taskRevision, run.taskRevision],
      [text.executionMode, snapshot.mode === 'test' ? text.testMode : text.runMode],
      [text.codeVersion, <CodeVersionNameLink projectId={run.projectId} codeVersionId={snapshot.codeVersionId} />],
      [text.runtime, runtimeLabels[snapshot.runtime.kind]],
      [codeSourceText.commandLine, snapshot.entrypoint.length ? <code className="break-word" data-testid="snapshot-command">{formatCommandLine(snapshot.entrypoint)}</code> : null],
    ]} />
    <details><summary>{text.source}</summary><JsonDetails value={snapshot.source} /></details>
    <details><summary>{text.runtime}</summary><JsonDetails value={snapshot.runtime} /></details>
    <details><summary>{text.requirements}</summary><JsonDetails value={snapshot.requirements} /></details>
    <details><summary>{text.environment}</summary><JsonDetails value={snapshot.environment} /></details>
    <h3>{text.sourceSnapshot}</h3>
    {snapshotArtifacts?.length ? <ul className="snapshot-artifacts">
      {snapshotArtifacts.map((artifact) => <li key={artifact.id}>
        <a href={trackingApi.artifactUrl(run.projectId, artifact.id)} download={artifact.path.split('/').pop()}>{artifact.path}</a>
        <code className="break-word">{artifact.sha256}</code>
      </li>)}
    </ul> : <p className="muted">{text.snapshotPending}</p>}
    <Link className="button small" to={`${base}/runs/${run.id}?tab=artifacts`}>{text.artifacts}</Link>
  </section>;
}
