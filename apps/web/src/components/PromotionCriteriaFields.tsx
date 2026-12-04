import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { PromotionCriterionDirection, PromotionCriterionMode } from '@mmt/contracts';
import {
  PROMOTION_DIRECTIONS,
  PROMOTION_MODES,
  getCriterionThresholdMeaning,
  previewCriterion,
  summarizeCriterion,
  type PromotionCriterionDraft,
} from '../lib/promotionPolicyInput';
import type { SuggestFieldValues } from '../types/form';
import { SuggestionInput } from './SuggestionInput';
import { useLocale } from '../i18n/useLocale';
import {
  criterionThresholdMeaningLabels,
  promotionDirectionLabels,
  promotionModeLabels,
} from '../i18n/promotion';
import { text } from '../i18n/catalog';
import { formatNote } from '../i18n/textJoining';
import { RequiredMark } from './RequiredMark';

// 入力した行を「werの基準との差 ≤ -0.01（改善が必要）」のように文で書き出し、しきい値の符号を
// APIが当てはめるとおりに読めるようにする。メトリクスとしきい値が正しくなるまでは何も出さない。
function CriterionPreview({ draft }: { draft: PromotionCriterionDraft }) {
  useLocale();
  const parsed = previewCriterion(draft);
  if (!parsed) return null;
  const meaning = getCriterionThresholdMeaning(parsed);
  return (
    <p className="muted promotion-criterion-preview">
      <span className="mono">{summarizeCriterion(parsed)}</span>
      {meaning && formatNote(criterionThresholdMeaningLabels[meaning])}
    </p>
  );
}

/** 基準のメトリクス名の候補と、入力した名前を引き直す時機。 */
export interface MetricSuggestions {
  suggest: SuggestFieldValues;
  refreshKey: string;
}

function CriterionRow({
  criterion,
  canRemove,
  metricSuggestions,
  onChange,
  onRemove,
}: {
  criterion: PromotionCriterionDraft;
  canRemove: boolean;
  metricSuggestions: MetricSuggestions;
  onChange: (changes: Partial<PromotionCriterionDraft>) => void;
  onRemove: () => void;
}) {
  useLocale();
  const id = useId();
  return (
    <div>
      <div className="promotion-criterion-row">
        <div className="field">
          <label htmlFor={`${id}-metric`}>
            {text.promotionCriterionMetric}
            <RequiredMark />
          </label>
          <SuggestionInput
            id={`${id}-metric`}
            value={criterion.metric}
            required
            placeholder="wer"
            suggest={metricSuggestions.suggest}
            offerWhenEmpty
            refreshKey={metricSuggestions.refreshKey}
            onChange={(metric) => onChange({ metric })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-direction`}>{text.promotionCriterionDirection}</label>
          <select
            id={`${id}-direction`}
            value={criterion.direction}
            onChange={(event) =>
              onChange({ direction: event.target.value as PromotionCriterionDirection })
            }
          >
            {PROMOTION_DIRECTIONS.map((direction) => (
              <option key={direction} value={direction}>
                {promotionDirectionLabels[direction]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-mode`}>{text.promotionCriterionMode}</label>
          <select
            id={`${id}-mode`}
            value={criterion.mode}
            onChange={(event) => onChange({ mode: event.target.value as PromotionCriterionMode })}
          >
            {PROMOTION_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {promotionModeLabels[mode]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-threshold`}>
            {text.promotionCriterionThreshold}
            <RequiredMark />
          </label>
          <input
            id={`${id}-threshold`}
            className="mono"
            inputMode="decimal"
            value={criterion.threshold}
            required
            onChange={(event) => onChange({ threshold: event.target.value })}
          />
        </div>
        <button
          type="button"
          className="icon-button field-action"
          aria-label={text.promotionRemoveCriterion}
          disabled={!canRemove}
          onClick={onRemove}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <CriterionPreview draft={criterion} />
    </div>
  );
}

/**
 * 合否の基準を編集する一覧。合格にはすべての基準を満たす必要がある。メトリクス名は評価のRunが
 * 記録したものから候補を出し、`metricHint`でその出どころを伝える。
 */
export function PromotionCriteriaFields({
  criteria,
  metricSuggestions,
  metricHint,
  onChange,
  onAdd,
  onRemove,
}: {
  criteria: PromotionCriterionDraft[];
  metricSuggestions: MetricSuggestions;
  metricHint: string;
  onChange: (key: string, changes: Partial<PromotionCriterionDraft>) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
}) {
  useLocale();
  return (
    <fieldset className="promotion-criteria">
      <legend>{text.promotionCriteria}</legend>
      <p className="muted">{text.promotionCriteriaHint}</p>
      <p className="field-hint">{metricHint}</p>
      {criteria.map((criterion) => (
        <CriterionRow
          key={criterion.key}
          criterion={criterion}
          metricSuggestions={metricSuggestions}
          canRemove={criteria.length > 1}
          onChange={(changes) => onChange(criterion.key, changes)}
          onRemove={() => onRemove(criterion.key)}
        />
      ))}
      {criteria.some((criterion) => criterion.mode === 'relative_delta') && (
        <p className="muted">{text.promotionRelativeDeltaHint}</p>
      )}
      <div>
        <button type="button" className="button small" onClick={onAdd}>
          <Plus size={15} />
          {text.promotionAddCriterion}
        </button>
      </div>
    </fieldset>
  );
}
