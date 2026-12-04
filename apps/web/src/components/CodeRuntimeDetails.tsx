import type { CodeVersion } from '@mmt/contracts';
import type { ReactNode } from 'react';
import { DetailsList } from './JsonDetails';
import { formatCommandLine } from '../lib/commandLine';
import { useLocale } from '../i18n/useLocale';
import { runtimeLabels } from '../i18n/runtime';
import { text } from '../i18n/catalog';
import { codeSourceText } from '../i18n/codeSource';

/**
 * コードバージョンの実行の設定。コマンドは保存した引数の配列ではなく、ターミナルに打つ1行の形で
 * 出す。`showsRuntimeKind`を外すのは、Runtimeを横の一覧などで既に出している画面。
 */
export function CodeRuntimeDetails({
  version,
  showsRuntimeKind = true,
}: {
  version: CodeVersion;
  showsRuntimeKind?: boolean;
}) {
  useLocale();
  const runtime = version.runtime;
  const entries: Array<[string, ReactNode]> = showsRuntimeKind
    ? [[text.runtime, runtimeLabels[runtime.kind]]]
    : [];
  if (runtime.kind === 'docker')
    entries.push([text.dockerImage, <code className="break-word">{runtime.image}</code>]);
  if (runtime.kind === 'singularity' || runtime.kind === 'apptainer')
    entries.push(
      [text.sifArtifact, <code>{runtime.artifactId}</code>],
      [text.sha256, <code className="break-word">{runtime.sha256}</code>],
    );
  if (runtime.kind !== 'python' && runtime.workingDirectory)
    entries.push([text.containerWorkingDirectory, <code>{runtime.workingDirectory}</code>]);
  entries.push([
    codeSourceText.commandLine,
    version.entrypoint.length ? (
      <code className="break-word">{formatCommandLine(version.entrypoint)}</code>
    ) : null,
  ]);
  entries.push([
    codeSourceText.testCommandLine,
    version.testEntrypoint?.length ? (
      <code className="break-word">{formatCommandLine(version.testEntrypoint)}</code>
    ) : null,
  ]);
  if (runtime.kind === 'python' && version.requirements.length)
    entries.push([codeSourceText.requirementsList, <pre>{version.requirements.join('\n')}</pre>]);
  return <DetailsList entries={entries} />;
}
