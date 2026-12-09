import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import type { Experiment } from '@mmt/contracts';
import { useExperimentListOpen } from '../../hooks/useExperimentListOpen';
import type { QueryState } from '../../hooks/useQuery';
import { Resource } from '../Feedback';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';
import { experimentMatchesSearch } from '../../lib/experimentList';
import { ExperimentTagBadges } from './ExperimentTagBadges';

export function ExperimentSidebar({
  experiments,
  selectedExperimentId,
  canEdit,
  onSelect,
  onCreate,
}: {
  experiments: QueryState<Experiment[]>;
  selectedExperimentId: string;
  canEdit: boolean;
  onSelect: (experimentId: string) => void;
  onCreate: () => void;
}) {
  useLocale();
  const [experimentSearch, setExperimentSearch] = useState('');
  const listId = useId();
  const list = useExperimentListOpen();
  // 広い画面で畳んだ一覧は、開くボタンだけの細い帯になる。
  const isRail = !list.isOpen && !list.isNarrow;
  function select(experimentId: string) {
    onSelect(experimentId);
    list.closeAfterSelect();
  }
  return (
    <aside className={`experiment-sidebar ${isRail ? 'collapsed' : ''}`.trim()}>
      <div className="sidebar-heading">
        <button
          type="button"
          className="experiment-list-toggle"
          aria-expanded={list.isOpen}
          aria-controls={listId}
          title={list.isOpen ? text.experimentListCollapse : text.experimentListExpand}
          onClick={list.toggle}
        >
          <ExperimentListToggleIcon isOpen={list.isOpen} isNarrow={list.isNarrow} />
          <span className={isRail ? 'sr-only' : undefined}>{text.experiments}</span>
        </button>
        {canEdit && list.isOpen && (
          <button className="icon-button" aria-label={text.newExperiment} onClick={onCreate}>
            <Plus size={18} />
          </button>
        )}
      </div>
      {/* 閉じても外さずに隠し、入力した検索を残す。 */}
      <div id={listId} className="experiment-list" hidden={!list.isOpen}>
        {/* 実験が無いうちは探すものが無いので、検索欄を出さない。 */}
        {experiments.value?.length !== 0 && (
          <input
            className="sidebar-search"
            aria-label={text.filterExperiments}
            placeholder={text.filterExperiments}
            value={experimentSearch}
            onChange={(event) => setExperimentSearch(event.target.value)}
          />
        )}
        <button
          className={`experiment-item ${!selectedExperimentId ? 'active' : ''}`}
          onClick={() => select('')}
        >
          {text.allExperiments}
        </button>
        <Resource query={experiments}>
          {(items) => {
            const shownItems = items.filter((item) => experimentMatchesSearch(item, experimentSearch));
            const emptyMessage = sidebarEmptyMessage({
              hasExperiments: items.length > 0,
              hasMatches: shownItems.length > 0,
              canEdit,
            });
            return (
              <>
                {shownItems.map((item) => (
                  <button
                    key={item.id}
                    className={`experiment-item ${item.id === selectedExperimentId ? 'active' : ''}`}
                    onClick={() => select(item.id)}
                  >
                    <span>{item.name}</span>
                    <small>{textTemplates.runCount(item.runCount)}</small>
                    <ExperimentTagBadges tags={item.tags} />
                  </button>
                ))}
                {emptyMessage && <p className="experiment-sidebar-empty">{emptyMessage}</p>}
              </>
            );
          }}
        </Resource>
      </div>
    </aside>
  );
}

/** 広い画面では横へ畳む印、狭い画面では上下に開け閉めする印。 */
function ExperimentListToggleIcon({ isOpen, isNarrow }: { isOpen: boolean; isNarrow: boolean }) {
  if (isNarrow) return isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />;
  return isOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />;
}

/**
 * Experimentが1つも出ないときは、ページの大きな空の表示ではなく一覧自身の短い1行を出す。
 * スマートフォンでは一覧は短いスクロールの箱で、背の高いメッセージは下端で切れてしまう。
 */
function sidebarEmptyMessage(state: {
  hasExperiments: boolean;
  hasMatches: boolean;
  canEdit: boolean;
}): string | null {
  if (!state.hasExperiments)
    return state.canEdit ? text.experimentSidebarEmpty : text.experimentsNoneForViewer;
  return state.hasMatches ? null : text.experimentSidebarNoMatch;
}
