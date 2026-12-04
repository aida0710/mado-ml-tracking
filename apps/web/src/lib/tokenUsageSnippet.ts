import { exportLine, joinLines, promptedSecretLines } from './shellSnippet';
import { clientApiUrl } from './clientApiUrl';

/**
 * tokenを発行した直後に出す、Python SDK（mado-tracking）を新しいtokenでProjectへ向けるシェルの
 * 設定。画面のほかの例と同じくtokenは含めない。tokenは`read -s`のプロンプトに貼り付けるので、
 * 例の文にもシェルの履歴にも残らない。
 */
export function buildTokenUsageSnippet(settings: { origin: string; projectId: string }): string {
  return joinLines([
    exportLine('MMT_API_URL', clientApiUrl(settings.origin)),
    exportLine('MMT_PROJECT_ID', settings.projectId),
    ...promptedSecretLines('MMT_API_TOKEN'),
  ]);
}
