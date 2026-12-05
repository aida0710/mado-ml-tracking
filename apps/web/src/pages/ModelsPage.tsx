import { useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { registryApi } from '../api/registry';
import type { AutomationExecutionFilter } from '../api/automation';
import { useProject } from '../hooks/useProject';
import { useRegistry } from '../hooks/useRegistry';
import { useShowsExecutionScreens } from '../hooks/useShowsExecutionScreens';
import { useModelAliasHistory } from '../hooks/useModelAliasHistory';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { ModelCreateDialog } from '../dialogs/ModelCreateDialog';
import { ModelVersionDialog } from '../dialogs/ModelVersionDialog';
import { ModelAutomationPanel } from '../components/ModelAutomationPanel';
import { ModelRegistryPanel } from '../components/ModelRegistryPanel';
import { PromotionPolicyPanel } from '../components/PromotionPolicyPanel';
import { AliasProtectionSettings } from '../components/AliasProtectionSettings';
import { PromotionDialog } from '../dialogs/PromotionDialog';
import { Tabs } from '../components/Tabs';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { modelsTextTemplates } from '../i18n/models';

export function ModelsPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const showsExecutionScreens = useShowsExecutionScreens(project.id);
  const [dialog, setDialog] = useState<'model' | 'version' | 'alias' | null>(null);
  const [view, setView] = useState<
    'registry' | 'rules' | 'history' | 'promotion' | 'protections'
  >('registry');
  // タブを出さないProjectでは、モデルとバージョンだけを出す。
  const shownView = showsExecutionScreens ? view : 'registry';
  const [aliasToRemove, setAliasToRemove] = useState<{ alias: string; version: string } | null>(
    null,
  );
  const [historyFilter, setHistoryFilter] = useState<AutomationExecutionFilter>({});
  const registry = useRegistry(`${project.id}:models`, {
    list: (signal) => registryApi.models(project.id, signal),
    versions: (id, signal) => registryApi.modelVersions(project.id, id, signal),
    parentId: (version) => version.modelId,
  });
  const aliasHistory = useModelAliasHistory(project.id, registry.selected?.id ?? null);
  const reloadRegistryAndAliasHistory = () => {
    registry.reload();
    aliasHistory.reload();
  };
  return (
    <section className="page models-page">
      {/* 見出しの操作はモデルとバージョンのタブのもの。ほかのタブは作成と再読み込みのボタンを自分の
          見出しに持つので、ここに出すと主ボタンと再読み込みが2つずつ並ぶ。 */}
      <PageHeader
        title={text.models}
        eyebrow={project.name}
        actions={
          shownView === 'registry' && (
            <>
              {canEdit && (
                <button className="button primary" onClick={() => setDialog('model')}>
                  <Plus size={15} />
                  {text.newModel}
                </button>
              )}
              <button
                className="icon-button"
                aria-label={text.refresh}
                onClick={reloadRegistryAndAliasHistory}
              >
                <RefreshCw size={17} />
              </button>
            </>
          )
        }
      />
      {/* 自動実行・昇格・Aliasの保護は、Jobを動かせるコンピュータがあるProjectだけで使う。 */}
      {showsExecutionScreens && (
        <Tabs
          tabs={[
            { key: 'registry', label: text.modelRegistry },
            { key: 'rules', label: text.automationRules },
            { key: 'history', label: text.automationHistory },
            { key: 'promotion', label: text.promotionPolicies },
            { key: 'protections', label: text.aliasProtections },
          ]}
          selected={view}
          onSelect={(key) => setView(key as typeof view)}
          panelId="model-tab-panel"
        />
      )}
      <div id="model-tab-panel" role={showsExecutionScreens ? 'tabpanel' : undefined}>
        {shownView === 'promotion' ? (
          <PromotionPolicyPanel initialModelId={registry.selected?.id ?? ''} />
        ) : shownView === 'protections' ? (
          <AliasProtectionSettings models={registry.list.value ?? []} />
        ) : shownView !== 'registry' ? (
          <ModelAutomationPanel
            view={shownView}
            initialFamily={registry.selected?.family}
            historyFilter={historyFilter}
            onHistoryFilterChange={setHistoryFilter}
            onShowRuleHistory={(ruleId) => {
              setHistoryFilter({ ruleId });
              setView('history');
            }}
          />
        ) : (
          <ModelRegistryPanel
            registry={registry}
            projectId={project.id}
            projectRole={project.role}
            canEdit={canEdit}
            aliasHistory={aliasHistory}
            onCreateVersion={() => setDialog('version')}
            onAssignAlias={() => setDialog('alias')}
            onRemoveAlias={setAliasToRemove}
          />
        )}
      </div>
      {dialog === 'model' && (
        <ModelCreateDialog
          projectId={project.id}
          onClose={() => setDialog(null)}
          onSaved={(model) => {
            setDialog(null);
            registry.reload();
            registry.selectItem(model.id);
          }}
        />
      )}
      {dialog === 'version' && registry.selected && (
        <ModelVersionDialog
          model={registry.selected}
          onClose={() => setDialog(null)}
          onSaved={(version) => {
            setDialog(null);
            registry.reload();
            registry.selectVersion(version.id);
          }}
        />
      )}
      {dialog === 'alias' && registry.selected && (
        <PromotionDialog
          model={registry.selected}
          versions={registry.versions.value ?? []}
          initial={{ versionId: registry.selectedVersion?.id }}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reloadRegistryAndAliasHistory();
          }}
        />
      )}
      {aliasToRemove && registry.selected && (
        <ConfirmDialog
          title={text.removeAlias}
          message={modelsTextTemplates.removeAliasConfirm(
            aliasToRemove.alias,
            aliasToRemove.version,
          )}
          confirmLabel={text.removeAlias}
          destructive
          onConfirm={() =>
            registryApi.removeAlias(project.id, registry.selected!.id, aliasToRemove.alias)
          }
          onConfirmed={() => {
            setAliasToRemove(null);
            reloadRegistryAndAliasHistory();
          }}
          onClose={() => setAliasToRemove(null)}
        />
      )}
    </section>
  );
}
