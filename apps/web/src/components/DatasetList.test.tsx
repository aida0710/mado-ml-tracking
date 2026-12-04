import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Dataset } from '@mmt/contracts';
import { DatasetList } from './DatasetList';

const dataset = (id: string, archivedAt: string | null = null) =>
  ({ id, name: `コーパス ${id}`, namespace: 'speech', latestVersion: 'v1', archivedAt }) as Dataset;

const render = ({ datasets, canEdit = true, selectedId }: { datasets: Dataset[]; canEdit?: boolean; selectedId?: string }) =>
  renderToStaticMarkup(
    <DatasetList
      datasets={datasets}
      selectedId={selectedId}
      includeArchived={false}
      canEdit={canEdit}
      runNames={new Map()}
      onIncludeArchivedChange={() => undefined}
      onSelect={() => undefined}
    />,
  );

describe('Datasetsの一覧', () => {
  it('1件も無いと、アーカイブの絞り込みを出さず、作れる人にはデータセットの作り方を出す', () => {
    const markup = render({ datasets: [] });
    expect(markup).not.toContain('アーカイブ済みも表示');
    expect(markup).not.toContain('登録はまだありません');
    expect(markup).toContain('［データセットを登録］で名前を付け、［バージョンを作成］で');
  });

  it('1件も無いとき、作れない人には空であることだけを出す', () => {
    const markup = render({ datasets: [], canEdit: false });
    expect(markup).toContain('データセットはまだありません。');
    expect(markup).not.toContain('データセットを登録');
  });

  it('データセットがあれば、アーカイブの絞り込みを出し、アーカイブしたものは選んだときだけ並べる', () => {
    const markup = render({ datasets: [dataset('a'), dataset('b', '2026-12-01T00:00:00Z')] });
    expect(markup).toContain('アーカイブ済みも表示');
    expect(markup).toContain('コーパス a');
    expect(markup).not.toContain('コーパス b');
    expect(render({ datasets: [dataset('a'), dataset('b', '2026-12-01T00:00:00Z')], selectedId: 'b' })).toContain(
      'コーパス b',
    );
  });

  it('アーカイブしたものだけのときは、空ではなく絞り込みで隠れていると出す', () => {
    const markup = render({ datasets: [dataset('b', '2026-12-01T00:00:00Z')] });
    expect(markup).toContain('アーカイブ済みのデータセットだけがあります。');
  });
});
