import { CodeSnippet } from './CodeSnippet';
import { buildTokenUsageSnippet } from '../lib/tokenUsageSnippet';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * tokenを発行した直後に出す、Python SDK（mado-tracking）のための環境変数。例にはtokenを含めない。
 * 実行するとtokenを尋ねるので、ダイアログから貼り付ける。
 */
export function TokenUsageSnippet({ projectId }: { projectId: string }) {
  useLocale();
  const snippet = buildTokenUsageSnippet({ origin: window.location.origin, projectId });
  return (
    <section className="field token-usage" aria-label={text.tokenUsage}>
      <span>{text.tokenUsage}</span>
      <CodeSnippet
        label={text.tokenUsageEnvironment}
        code={snippet}
        copyLabel={text.copyTokenUsage}
      />
      <p className="field-hint">{text.tokenUsageHint}</p>
    </section>
  );
}
