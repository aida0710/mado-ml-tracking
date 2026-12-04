import type { AuditEvent } from '@mmt/contracts';
import { projectHomePath } from '../layout/navigationLinks';
import { computerDetailsPath, settingsSectionPath } from '../layout/settingsSections';
import { auditResourceTypeLabels } from '../i18n/auditLog';
import { isUuid } from './uuid';

type AuditResourceEvent = Pick<
  AuditEvent,
  'resourceType' | 'resourceId' | 'resourceName' | 'projectId'
>;

/** 監査ログの「対象」の出し方。名前が分からない対象は、IDだけを小さく出す。 */
export interface AuditResourceView {
  typeLabel: string;
  /** 対象の名前。保存先やgroupのように、IDそのものが名前の対象はIDを使う。 */
  name: string | null;
  /** 対象を開く画面。名前が分かり、開ける画面があるときだけ。 */
  path: string | null;
}

// Projectの中の対象を開く画面。各画面がこのクエリで1件を選んで開く。
const PROJECT_RESOURCE_PATHS: Record<string, (resourceId: string) => string> = {
  run: (id) => `runs/${id}`,
  sweep: (id) => `sweeps/${id}`,
  report: (id) => `reports/${id}`,
  experiment: (id) => `experiments?experiment=${id}`,
  model: (id) => `models?id=${id}`,
  model_version: (id) => `models?version=${id}`,
  dataset: (id) => `datasets?id=${id}`,
  dataset_version: (id) => `datasets?version=${id}`,
  hook: (id) => `hooks?hook=${id}`,
};

// 全体管理の画面にある対象。全体管理者だけが開けるので、全体の監査ログでだけリンクにする。
const ADMIN_RESOURCE_SECTIONS = {
  user: 'users',
  launcher: 'launchers',
  storage_backend: 'storage',
  plugin: 'plugins',
} as const;

function resourcePath(
  event: AuditResourceEvent & { resourceId: string },
  linksAdminScreens: boolean,
): string | null {
  const { resourceType, resourceId, projectId } = event;
  if (resourceType === 'project') return projectHomePath(resourceId);
  // 全体設定のコンピュータの画面は誰でも開ける。見せられないコンピュータには名前が付かない。
  if (resourceType === 'compute_target') return computerDetailsPath(resourceId);
  const projectResourcePath = PROJECT_RESOURCE_PATHS[resourceType];
  if (projectResourcePath)
    return projectId ? `/projects/${projectId}/${projectResourcePath(resourceId)}` : null;
  if (!linksAdminScreens || !(resourceType in ADMIN_RESOURCE_SECTIONS)) return null;
  return settingsSectionPath(
    ADMIN_RESOURCE_SECTIONS[resourceType as keyof typeof ADMIN_RESOURCE_SECTIONS],
  );
}

/**
 * 対象の種類・名前・開く画面。名前の無い対象（消えたもの、ほかのProjectのもの）はリンクに
 * しない。`linksAdminScreens`は、全体管理の画面へのリンクを付けてよいか（全体の監査ログ）。
 */
export function auditResourceView(
  event: AuditResourceEvent,
  { linksAdminScreens }: { linksAdminScreens: boolean },
): AuditResourceView {
  const typeLabel = auditResourceTypeLabels[event.resourceType] ?? event.resourceType;
  const { resourceId } = event;
  const name =
    event.resourceName ?? (resourceId !== null && !isUuid(resourceId) ? resourceId : null);
  if (resourceId === null || name === null) return { typeLabel, name, path: null };
  return { typeLabel, name, path: resourcePath({ ...event, resourceId }, linksAdminScreens) };
}
