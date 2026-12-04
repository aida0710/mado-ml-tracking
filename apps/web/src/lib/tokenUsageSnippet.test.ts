import { describe, expect, it } from 'vitest';
import { buildTokenUsageSnippet } from './tokenUsageSnippet';

const PROJECT_ID = '0b5c7a52-6b8e-4d7a-9a58-1f7d1c2b3a4e';

describe('tokenを発行した直後の設定例', () => {
  it('tokenを含まず、read -s で1回だけ受け取って Mado SDK へ渡す', () => {
    expect(
      buildTokenUsageSnippet({ origin: 'https://mmt.example.test/', projectId: PROJECT_ID }),
    ).toBe(
      [
        'export MMT_API_URL=https://mmt.example.test',
        `export MMT_PROJECT_ID=${PROJECT_ID}`,
        "printf 'API token: '; read -r -s MMT_API_TOKEN; echo",
        'export MMT_API_TOKEN',
        '',
      ].join('\n'),
    );
  });

  it('shellで特別な意味を持つ文字を含む値は single quote で囲む', () => {
    const snippet = buildTokenUsageSnippet({ origin: 'http://host', projectId: "it's" });
    expect(snippet).toContain(`export MMT_PROJECT_ID='it'\\''s'`);
  });
});
