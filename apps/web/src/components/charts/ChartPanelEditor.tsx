import { useId, useState } from 'react';
import type { ChartPanelKind, DistributionKeySummary, RunGroupBy } from '@mmt/contracts';
import { Dialog } from '../Dialog';
import type { ChartDisplaySettings, ChartDistributionOptions } from './chartProps';
import { DistributionChartPanelFields } from './DistributionChartPanelFields';
import { LineChartPanelFields } from './LineChartPanelFields';
import { RunGroupingControl } from './RunGroupingControl';
import type { QueryState } from '../../hooks/useQuery';
import { isCompleteGrouping } from '../../lib/runGrouping';
import {
  createDistributionPanelConfig,
  createLinePanelConfig,
  type NewChartPanel,
  type NewDistributionChartPanel,
  type NewLineChartPanel,
} from '../../lib/chartPanelLayout';
import { fitDistributionPanel, type DistributionPanelChoices } from '../../lib/distributionPanelChoices';
import { distributionKeyNames, distributionValueTypeOf, isHistogramOnlyKey } from '../../lib/distributionKeys';
import { distributionsText } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/** 保存するパネルの設定に含まれない、パネルの表示設定。 */
export type ChartPanelViewSettings = Pick<ChartDisplaySettings, 'xScale' | 'showRaw'>;

export interface ChartPanelDraft {
  panel: NewChartPanel;
  view: ChartPanelViewSettings;
}

/** グループ化のキーの候補。Runをグループ化できない場所（単一のRun）では無い。 */
export interface ChartGroupingOptions {
  tagKeys: readonly string[];
  paramKeys: readonly string[];
}

// 分布の選択肢が無いページ（システムメトリクス）。分布のパネルは作れないが、型のために空の一覧を持つ。
const NO_DISTRIBUTION_KEYS: QueryState<readonly DistributionKeySummary[]> = {
  value: [],
  loading: false,
  error: null,
  reload: () => {},
};

const kindLabels: Record<ChartPanelKind, string> = {
  get line() { return distributionsText.chartPanelKindLine; },
  get distribution() { return distributionsText.chartPanelKindDistribution; },
};

/**
 * 1つのパネルの種類と中身を選ぶ。種類を切り替えても、それぞれの種類の下書きは閉じるまで残す。
 * `distributions`が無いページ（システムメトリクス）は線のパネルだけ。分布のパネルは、下書きを
 * 選べる範囲へ直したもの（fitDistributionPanel）を選択欄に出して保存する。画面に見えている設定と
 * 保存する設定を同じにするため。下書きそのものは直さないので、keyを戻せば選んでいた値に戻る。
 */
export function ChartPanelEditor({
  dialogTitle,
  initial,
  metricKeys,
  distributions,
  grouping,
  submitLabel = text.save,
  onSave,
  onClose,
}: {
  dialogTitle: string;
  initial: ChartPanelDraft;
  metricKeys: readonly string[];
  distributions?: ChartDistributionOptions;
  grouping?: ChartGroupingOptions;
  /** 確定のボタンの名前。既定の［保存］は既にある図の設定。新しい図を足すときは［追加］を渡す。 */
  submitLabel?: string;
  onSave: (draft: ChartPanelDraft) => void;
  onClose: () => void;
}) {
  useLocale();
  const id = useId();
  const [kind, setKind] = useState<ChartPanelKind>(initial.panel.kind);
  const [title, setTitle] = useState(initial.panel.title ?? '');
  const [linePanel, setLinePanel] = useState<NewLineChartPanel>(() =>
    initial.panel.kind === 'line' ? initial.panel : createLinePanelConfig([]),
  );
  const distributionKeys = distributions?.keys ?? NO_DISTRIBUTION_KEYS;
  const keySummaries = distributionKeys.value ?? [];
  const [firstDistributionKey = ''] = distributionKeyNames(keySummaries);
  const [distributionDraft, setDistributionDraft] = useState<NewDistributionChartPanel>(() =>
    initial.panel.kind === 'distribution'
      ? initial.panel
      : createDistributionPanelConfig(firstDistributionKey, distributions?.defaultCombine),
  );
  // keyの一覧が届く前に開いたときは、届いた一覧の先頭のkeyを下書きに入れる（空のkeyでは保存できない）。
  if (!distributionDraft.distributionKey && firstDistributionKey)
    setDistributionDraft({ ...distributionDraft, distributionKey: firstDistributionKey });
  const [view, setView] = useState(initial.view);
  const choices: DistributionPanelChoices = {
    canCombine: distributions?.canCombine ?? false,
    canShowTrend: distributions?.canShowTrend ?? false,
    isHistogramOnly: isHistogramOnlyKey(keySummaries, distributionDraft.distributionKey),
    valueType: distributionValueTypeOf(keySummaries, distributionDraft.distributionKey),
  };
  const distributionPanel = fitDistributionPanel(distributionDraft, choices);
  const contents: NewChartPanel = kind === 'line' ? linePanel : distributionPanel;
  const isGroupable = grouping !== undefined && (contents.kind === 'line' || contents.combine !== 'none');
  const isGroupingIncomplete =
    isGroupable && contents.groupBy !== undefined && !isCompleteGrouping(contents.groupBy);
  const isMetricMissing = contents.kind === 'line' && !contents.metricKeys.length;
  const isDistributionKeyMissing = contents.kind === 'distribution' && !contents.distributionKey;
  // メトリクスを選んでいないことは、確定のボタンを押したときに知らせる（開いた直後は選ぶ前なので出さない）。
  // 分布のkeyは一覧の先頭が入るので、空になるのはkeyが1つも無いときだけで、それは欄が知らせる。
  const canSubmit = !isDistributionKeyMissing && !isGroupingIncomplete;
  const [wasSubmitted, setWasSubmitted] = useState(false);

  function changeGrouping(groupBy: RunGroupBy | undefined) {
    if (kind === 'line') {
      const { groupBy: _previous, ...rest } = linePanel;
      setLinePanel(groupBy ? { ...rest, groupBy } : rest);
    } else {
      const { groupBy: _previous, ...rest } = distributionDraft;
      setDistributionDraft(groupBy ? { ...rest, groupBy } : rest);
    }
  }

  return (
    <Dialog title={dialogTitle} onClose={onClose} size="wide" className="chart-panel-editor">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setWasSubmitted(true);
          if (!canSubmit || isMetricMissing) return;
          const { title: _title, ...rest } = contents;
          const trimmed = title.trim();
          onSave({ panel: trimmed ? { ...rest, title: trimmed } : rest, view });
        }}
      >
        <div className="field">
          <label htmlFor={`${id}-title`}>{text.chartPanelTitle}</label>
          <input
            id={`${id}-title`}
            value={title}
            placeholder={text.chartPanelTitleHint}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        {distributions && (
          <fieldset className="chart-panel-kind">
            <legend>{distributionsText.chartPanelKind}</legend>
            <div className="chart-panel-kind-options" role="radiogroup" aria-label={distributionsText.chartPanelKind}>
              {(Object.keys(kindLabels) as ChartPanelKind[]).map((option) => (
                <label key={option} className={kind === option ? 'active' : ''}>
                  <input
                    type="radio"
                    name={`${id}-kind`}
                    checked={kind === option}
                    onChange={() => setKind(option)}
                  />
                  {kindLabels[option]}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {kind === 'line' ? (
          <LineChartPanelFields
            panel={linePanel}
            view={view}
            metricKeys={metricKeys}
            wasSubmitted={wasSubmitted}
            onChange={(change) => {
              setLinePanel(change.panel);
              setView(change.view);
            }}
          />
        ) : (
          <DistributionChartPanelFields
            panel={distributionPanel}
            keys={distributionKeys}
            choices={choices}
            onChange={(change) => setDistributionDraft((draft) => ({ ...draft, ...change }))}
          />
        )}
        {isGroupable && (
          <RunGroupingControl
            value={contents.groupBy}
            tagKeys={grouping.tagKeys}
            paramKeys={grouping.paramKeys}
            onChange={changeGrouping}
          />
        )}
        <footer>
          <button type="button" className="button" onClick={onClose}>
            {text.cancel}
          </button>
          <button className="button primary" disabled={!canSubmit}>
            {submitLabel}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
