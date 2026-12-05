import { describe, expect, it } from 'vitest';
import { PROJECT_SETTINGS_SECTION_IDS, projectSettingsSectionGroups } from './projectSettingsSections';

const sectionIdsOf = (isProjectAdmin: boolean) =>
  projectSettingsSectionGroups(isProjectAdmin).flatMap((group) =>
    group.sections.map((section) => section.id),
  );

describe('プロジェクト設定の目次', () => {
  it('Project adminにはすべての節を、ページの並びのとおりに出す', () => {
    expect(sectionIdsOf(true)).toEqual(Object.values(PROJECT_SETTINGS_SECTION_IDS));
  });

  it('節を基本・アクセス・接続・運用の組に分ける', () => {
    expect(
      projectSettingsSectionGroups(true).map((group) => [
        group.label,
        group.sections.map((section) => section.label),
      ]),
    ).toEqual([
      ['基本', ['プロジェクト', 'Artifactの使用量']],
      ['アクセス', ['Members', 'Authentik group', 'Service Accounts', '自分のAPI token']],
      ['接続', ['SDKから接続', 'S3のストレージ接続', 'データセットの共有']],
      ['運用', ['通知', '監査ログ', 'プロジェクトをアーカイブ']],
    ]);
  });

  it('Project admin以外には、見えない節（Service Accounts・通知・監査ログ・アーカイブ）を出さない', () => {
    expect(sectionIdsOf(false)).toEqual([
      'settings-project',
      'settings-usage',
      'settings-members',
      'settings-groups',
      'settings-tokens',
      'settings-connection',
      'settings-storage-connections',
      'settings-dataset-shares',
    ]);
  });

  it('Project admin以外には、節が1つも見えない運用の組を見出しごと出さない', () => {
    expect(projectSettingsSectionGroups(false).map((group) => group.label)).toEqual([
      '基本',
      'アクセス',
      '接続',
    ]);
  });

  it('「SDKから接続」のすぐ前に、そのtokenを発行する「自分のAPI token」を置く', () => {
    const ids = sectionIdsOf(true);
    expect(ids.indexOf('settings-connection')).toBe(ids.indexOf('settings-tokens') + 1);
  });
});
