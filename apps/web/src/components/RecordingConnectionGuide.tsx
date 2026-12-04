import { useId } from 'react';
import { TOKEN_PURPOSE_SCOPES, type Experiment } from '@mmt/contracts';
import { CodeSnippet } from './CodeSnippet';
import { CopyableValue } from './CopyableValue';
import { ProjectTokenButton } from './ProjectTokenButton';
import { useProject } from '../hooks/useProject';
import { PROJECT_SETTINGS_SECTION_IDS } from '../lib/projectSettingsSections';
import { buildSdkConnectionSnippets } from '../lib/sdkConnectionSnippets';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * Python SDK（mado-tracking）からこのProjectへ記録する方法。コピーするIDと、それを入れた例を
 * 示す。設定のページではProjectのID、Experimentsの画面では選んだExperimentのIDも
 * 出す。URLはページを開いたときのアドレスから作る。Webのサーバーが/apiをAPIへ転送するため。
 *
 * 設定のページ（`isInProjectSettings`）では、自分のtokenを発行する所を同じページの「自分のAPI
 * token」の1か所にし、ここからはそこへ案内する。設定のページは節が多いので、長い設定例は畳む。
 * Experimentsの画面では、開いた案内の中でそのまま記録用のtokenを発行できる。
 */
export function RecordingConnectionGuide({
  experiment,
  isInProjectSettings = false,
}: {
  experiment?: Pick<Experiment, 'id'>;
  isInProjectSettings?: boolean;
}) {
  useLocale();
  const { project } = useProject();
  const headingId = useId();
  const snippets = buildSdkConnectionSnippets({
    origin: window.location.origin,
    projectId: project.id,
    experimentId: experiment?.id,
  });
  const examples = (
    <>
      <CodeSnippet label={text.recordingSdkInstall} code={snippets.install} />
      <CodeSnippet label={text.recordingEnvironment} code={snippets.environment} />
      <CodeSnippet label={text.recordingPython} code={snippets.python} />
    </>
  );
  return (
    <section className="settings-section recording-connection" aria-labelledby={headingId}>
      <div className="section-heading">
        <h2 id={headingId}>{text.recordingConnection}</h2>
        {!isInProjectSettings && (
          <ProjectTokenButton label={text.issueProjectToken} scopes={TOKEN_PURPOSE_SCOPES.recording} />
        )}
      </div>
      <dl className="connection-values">
        <ConnectionValue name={text.projectId} value={project.id} />
        {experiment && <ConnectionValue name={text.experimentId} value={experiment.id} />}
      </dl>
      {isInProjectSettings && (
        <p className="muted">
          {text.recordingTokenIssuedIn}{' '}
          <a href={`#${PROJECT_SETTINGS_SECTION_IDS.tokens}`}>{text.personalTokens}</a>
        </p>
      )}
      <div className="recording-connection-panel">
        {isInProjectSettings ? (
          <details className="recording-connection-examples">
            <summary>{text.recordingExamples}</summary>
            {examples}
          </details>
        ) : (
          examples
        )}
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
