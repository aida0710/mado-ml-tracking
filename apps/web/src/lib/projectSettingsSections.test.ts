import { describe, expect, it } from 'vitest';
import { PROJECT_SETTINGS_SECTION_IDS, projectSettingsSections } from './projectSettingsSections';

describe('プロジェクト設定の目次', () => {
  it('Project adminにはすべての節を、ページの並びのとおりに出す', () => {
    expect(projectSettingsSections(true).map((section) => section.id)).toEqual(
      Object.values(PROJECT_SETTINGS_SECTION_IDS),
    );
  });

  it('Project admin以外には、見えない節（Service Accounts・通知・監査ログ・アーカイブ）を出さない', () => {
    const ids = projectSettingsSections(false).map((section) => section.id);
    expect(ids).toEqual([
      'settings-project',
      'settings-usage',
      'settings-storage-connections',
      'settings-members',
      'settings-groups',
      'settings-dataset-shares',
      'settings-connection',
      'settings-tokens',
    ]);
  });

  it('SDKからの接続のすぐ後に、そのtokenを発行する「自分のAPI token」を置く', () => {
    const ids = projectSettingsSections(true).map((section) => section.id);
    expect(ids.indexOf('settings-tokens')).toBe(ids.indexOf('settings-connection') + 1);
  });
});
