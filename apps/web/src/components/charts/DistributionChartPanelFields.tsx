import { useId } from 'react';
import {
  DISTRIBUTION_PANEL_MAX_CATEGORIES,
  type DistributionChartPanelConfig,
  type DistributionCombine,
  type DistributionKeySummary,
  type DistributionPanelSort,
} from '@mmt/contracts';
import { ErrorNotice, Loading } from '../Feedback';
import type { QueryState } from '../../hooks/useQuery';
import type { NewDistributionChartPanel } from '../../lib/chartPanelLayout';
import {
  allowedCombines,
  allowedDisplays,
  allowedValueModes,
  clampMaxCategories,
  type DistributionPanelChoices,
} from '../../lib/distributionPanelChoices';
import { distributionKeyNames, isHistogramOnlyKey } from '../../lib/distributionKeys';
import { distributionsText, distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

type Display = DistributionChartPanelConfig['display'];
type ValueMode = DistributionChartPanelConfig['valueMode'];
type TrendXAxis = DistributionChartPanelConfig['xAxis'];

const displayLabels: Record<Display, string> = {
  get bars() { return distributionsText.displayBars; },
  get lines() { return distributionsText.displayLines; },
};
const combineLabels: Record<DistributionCombine, string> = {
  get none() { return distributionsText.combineNone; },
  get sum() { return distributionsText.combineSum; },
  get mean() { return distributionsText.combineMean; },
};
const valueModeLabels: Record<ValueMode, string> = {
  get value() { return distributionsText.valueModeValue; },
  get share() { return distributionsText.valueModeShare; },
};
const sortLabels: Record<DistributionPanelSort, string> = {
  get value_desc() { return distributionsText.sortValueDesc; },
  get value_asc() { return distributionsText.sortValueAsc; },
  get label() { return distributionsText.sortLabel; },
};
const trendXAxisLabels: Record<TrendXAxis, string> = {
  get step() { return text.chartXAxisStep; },
  get wall_time() { return text.chartXAxisWallTime; },
};

/**
 * 分布のパネルのkey、表示、まとめ方、値、並び、本数、推移の横軸。選べないもの（`choices`）は
 * 出さないか選べなくする。`panel`は選べる範囲へ直したもの（fitDistributionPanel）を渡し、選択欄が
 * 保存する値を出すようにする。変えた項目だけを`onChange`で返す。keyの一覧が届くまでは読み込み中か
 * 失敗を出し、「記録が無い」は届いた一覧が空のときだけ出す。
 */
export function DistributionChartPanelFields({
  panel,
  keys,
  choices,
  onChange,
}: {
  panel: NewDistributionChartPanel;
  keys: QueryState<readonly DistributionKeySummary[]>;
  choices: DistributionPanelChoices;
  onChange: (change: Partial<NewDistributionChartPanel>) => void;
}) {
  useLocale();
  const id = useId();
  const keySummaries = keys.value ?? [];
  const keyNames = distributionKeyNames(keySummaries);
  const displays = allowedDisplays(choices);
  const combines = allowedCombines(choices);
  const valueModes = allowedValueModes(choices);
  const isTrend = panel.display === 'lines';

  if (keys.error) return <ErrorNotice message={keys.error} retry={keys.reload} />;
  if (!keys.value) return <Loading />;
  if (!keyNames.length) return <p className="muted">{distributionsText.distributionKeysNone}</p>;
  return (
    <div className="distribution-panel-fields">
      <div className="field">
        <label htmlFor={`${id}-key`}>{distributionsText.distributionKey}</label>
        <select
          id={`${id}-key`}
          className="mono"
          value={panel.distributionKey}
          onChange={(event) => onChange({ distributionKey: event.target.value })}
        >
          {!keyNames.includes(panel.distributionKey) && (
            <option value={panel.distributionKey}>{panel.distributionKey}</option>
          )}
          {keyNames.map((key) => (
            <option key={key} value={key}>
              {isHistogramOnlyKey(keySummaries, key) ? distributionsTextTemplates.histogramKeyLabel(key) : key}
            </option>
          ))}
        </select>
      </div>
      <div className="chart-controls">
        <div className="chart-control">
          <label htmlFor={`${id}-display`}>{distributionsText.display}</label>
          <select
            id={`${id}-display`}
            value={panel.display}
            onChange={(event) => onChange({ display: event.target.value as Display })}
          >
            {(Object.keys(displayLabels) as Display[]).map((display) => (
              <option key={display} value={display} disabled={!displays.includes(display)}>
                {displayLabels[display]}
              </option>
            ))}
          </select>
        </div>
        {isTrend ? (
          <div className="chart-control">
            <label htmlFor={`${id}-x-axis`}>{distributionsText.linesXAxis}</label>
            <select
              id={`${id}-x-axis`}
              value={panel.xAxis}
              onChange={(event) => onChange({ xAxis: event.target.value as TrendXAxis })}
            >
              {(Object.keys(trendXAxisLabels) as TrendXAxis[]).map((xAxis) => (
                <option key={xAxis} value={xAxis}>
                  {trendXAxisLabels[xAxis]}
                </option>
              ))}
            </select>
          </div>
        ) : (
          combines.length > 1 && (
            <div className="chart-control">
              <label htmlFor={`${id}-combine`}>{distributionsText.combine}</label>
              <select
                id={`${id}-combine`}
                value={panel.combine}
                onChange={(event) => onChange({ combine: event.target.value as DistributionCombine })}
              >
                {combines.map((combine) => (
                  <option key={combine} value={combine}>
                    {combineLabels[combine]}
                  </option>
                ))}
              </select>
            </div>
          )
        )}
        {valueModes.length > 1 && (
          <div className="chart-control">
            <label htmlFor={`${id}-value-mode`}>{distributionsText.valueMode}</label>
            <select
              id={`${id}-value-mode`}
              value={panel.valueMode}
              onChange={(event) => onChange({ valueMode: event.target.value as ValueMode })}
            >
              {valueModes.map((valueMode) => (
                <option key={valueMode} value={valueMode}>
                  {valueModeLabels[valueMode]}
                </option>
              ))}
            </select>
          </div>
        )}
        {!choices.isHistogramOnly && !isTrend && (
          <div className="chart-control">
            <label htmlFor={`${id}-sort`}>{distributionsText.sort}</label>
            <select
              id={`${id}-sort`}
              value={panel.sort}
              onChange={(event) => onChange({ sort: event.target.value as DistributionPanelSort })}
            >
              {(Object.keys(sortLabels) as DistributionPanelSort[]).map((sort) => (
                <option key={sort} value={sort}>
                  {sortLabels[sort]}
                </option>
              ))}
            </select>
          </div>
        )}
        {!choices.isHistogramOnly && (
          <div className="chart-control">
            <label htmlFor={`${id}-max-categories`}>{distributionsText.maxCategories}</label>
            <input
              id={`${id}-max-categories`}
              type="number"
              min={1}
              max={DISTRIBUTION_PANEL_MAX_CATEGORIES}
              step={1}
              value={panel.maxCategories}
              aria-describedby={`${id}-max-categories-range`}
              onChange={(event) => onChange({ maxCategories: clampMaxCategories(event.target.valueAsNumber) })}
            />
            <small id={`${id}-max-categories-range`} className="muted">
              {distributionsTextTemplates.maxCategoriesRange(DISTRIBUTION_PANEL_MAX_CATEGORIES)}
            </small>
          </div>
        )}
      </div>
      {choices.isHistogramOnly && choices.canShowTrend && (
        <p className="muted distribution-panel-hint">{distributionsText.displayLinesHistogram}</p>
      )}
      {choices.valueType === 'score' && (
        <p className="muted distribution-panel-hint">{distributionsText.scoreChoices}</p>
      )}
    </div>
  );
}
