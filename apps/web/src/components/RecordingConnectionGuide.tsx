import { useId } from 'react';
import { TOKEN_PURPOSE_SCOPES, type Experiment } from '@mmt/contracts';
import { CodeSnippet } from './CodeSnippet';
import { CopyableValue } from './CopyableValue';
import { ProjectTokenButton } from './ProjectTokenButton';
import { useProject } from '../hooks/useProject';
import { buildSdkConnectionSnippets } from '../lib/sdkConnectionSnippets';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * Python SDK（mado-tracking）からこのProjectへ記録する方法。コピーするIDと、それを入れた例を
 * 示す。設定のページではProjectのID、Experimentsの画面では選んだExperimentのIDも
 * 出す。URLはページを開いたときのアドレスから作る。Webのサーバーが/apiをAPIへ転送するため。
 */
export function RecordingConnectionGuide({
  experiment,
  onTokenCreated,
}: {
  experiment?: Pick<Experiment, 'id'>;
  onTokenCreated?: () => void;
}) {
  useLocale();
  const { project } = useProject();
  const headingId = useId();
  const snippets = buildSdkConnectionSnippets({
    origin: window.location.origin,
    projectId: project.id,
    experimentId: experiment?.id,
  });
  return (
    <section className="settings-section recording-connection" aria-labelledby={headingId}>
      <div className="section-heading">
        <h2 id={headingId}>{text.recordingConnection}</h2>
        <ProjectTokenButton
          label={text.recordingConnectionIssueToken}
          scopes={TOKEN_PURPOSE_SCOPES.recording}
          onCreated={onTokenCreated}
        />
      </div>
      <dl className="connection-values">
        <ConnectionValue name={text.projectId} value={project.id} />
        {experiment && <ConnectionValue name={text.experimentId} value={experiment.id} />}
      </dl>
      <div className="recording-connection-panel">
        <CodeSnippet label={text.recordingSdkInstall} code={snippets.install} />
        <CodeSnippet label={text.recordingEnvironment} code={snippets.environment} />
        <CodeSnippet label={text.recordingPython} code={snippets.python} />
        <p className="muted">
          {experiment ? text.recordingSdkExperimentByName : text.recordingSdkNamedExperiment}
        </p>
        <p className="muted">{text.recordingServiceAccountHint}</p>
      </div>
    </section>
  );
}

function ConnectionValue({ name, value }: { name: string; value: string }) {
  useLocale();
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <CopyableValue value={value} />
      </dd>
    </div>
  );
}
