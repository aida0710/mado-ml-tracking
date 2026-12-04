import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComputeTargetOverview } from '@mmt/contracts';
import { ComputerOverviewTable } from './ComputerOverviewTable';
import { text } from '../i18n/catalog';
import {
  automaticSiteOverview,
  ownSiteOverview,
  privatePcOverview,
  publicSshOverview,
} from '../../tests/fixtures/computers';

const renderTable = (targets: ComputeTargetOverview[], userId = 'bob') =>
  renderToStaticMarkup(
    <ComputerOverviewTable
      targets={targets}
      user={{ id: userId }}
      selectedTargetId={null}
      onOpen={() => undefined}
    />,
  );

describe('全体設定のコンピュータ一覧', () => {
  it('他の人のPrivateも名前・種類・所有者・公開範囲・状態だけで出し、詳細は開けない', () => {
    const html = renderTable([publicSshOverview, privatePcOverview]);
    expect(html).toContain('Alice PC');
    expect(html).toContain('Alice');
    expect(html).toContain('Private');
    expect(html).toContain('lucide-lock');
    expect(html).toContain('手動投入');
    expect(html).toContain('使えない');
    expect(html).not.toContain('data-testid="target-details-pc"');
    expect(html).toContain('data-testid="target-details-target"');
    // 開けない行は、押せる見た目にもしない。
    expect(html.match(/class="clickable-row"/g)).toHaveLength(1);
  });

  it('使えるものと管理するものは詳細を開け、行には編集・切り替え・確認のボタンを並べない', () => {
    const html = renderTable([{ ...publicSshOverview, canManage: true }, ownSiteOverview]);
    expect(html).toContain('data-testid="target-details-bob-site"');
    expect(html).not.toContain('data-testid="target-edit-');
    expect(html).not.toContain('data-testid="target-toggle-');
    expect(html).not.toContain('data-testid="target-check-');
    expect(html).toContain('自分');
  });

  it('管理だけできる他人のPrivate（全体管理者）は、開けるが「使えない」と出す', () => {
    const html = renderTable([{ ...privatePcOverview, canManage: true }], 'admin');
    expect(html).toContain('data-testid="target-details-pc"');
    expect(html).toContain('使えない');
  });

  it('自動投入のsiteにはランチャーの状態と所有者を表示する', () => {
    const html = renderTable([automaticSiteOverview, { ...publicSshOverview, ownerUserId: 'admin', ownerName: null }]);
    expect(html).toContain('main（最終応答');
    expect(html).toContain('admin');
    expect(html).toContain('有効');
  });

  it('まだ1台も無いときは、空であることとコンピュータの足し方を出す', () => {
    const html = renderTable([]);
    expect(html).toContain(text.noComputers);
    expect(html).toContain(text.noComputersNextStep);
    expect(html).not.toContain('<table');
  });
});
