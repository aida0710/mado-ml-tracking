import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComputerSetupFields } from './ComputerSetupFields';
import { newTargetFormValues } from '../lib/targetInput';
import { text } from '../i18n/catalog';

const noSuggestions = async () => ({ items: [] });

function renderSetupFields() {
  return renderToStaticMarkup(
    <ComputerSetupFields
      values={newTargetFormValues({ canAddSshOrLocal: true })}
      onChange={() => undefined}
      result={null}
      suggestWorkDirectory={noSuggestions}
      suggestPython={noSuggestions}
      suggestionsRefreshKey=""
      concurrencyFollowsGpus={false}
      onConcurrencyEdited={() => undefined}
    />,
  );
}

describe('接続後の設定の欄', () => {
  it('対応Runtimeは1つ以上選ぶ欄なので、見出しに必須の印が付く', () => {
    const legend = renderSetupFields()
      .match(/<legend>[\s\S]*?<\/legend>/g)
      ?.find((html) => html.includes(text.runtimeKinds));
    expect(legend).toContain('class="required"');
  });
});
