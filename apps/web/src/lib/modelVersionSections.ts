import type { PageSection } from '../components/PageSectionNavigation';
import { text } from '../i18n/catalog';
import { commentsText } from '../i18n/comments';
import { evaluationText } from '../i18n/evaluation';
import { trainingText } from '../i18n/training';

/** モデルバージョンの画面の各部分の要素id。ページとその目次の両方が読む。 */
export const MODEL_VERSION_SECTION_IDS = {
  summary: 'model-version-summary',
  lineage: 'model-version-lineage',
  trainingSource: 'model-version-training-source',
  automation: 'model-version-automation',
  evaluationResults: 'model-version-evaluation-results',
  evaluationComparison: 'model-version-evaluation-comparison',
  promotionCheck: 'model-version-promotion-check',
  promotionEvaluations: 'model-version-promotion-evaluations',
  comments: 'model-version-comments',
} as const;

const ids = MODEL_VERSION_SECTION_IDS;

/**
 * この利用者に見える、モデルバージョンの画面の部分。ページの並びのとおり。昇格の判定は昇格できる
 * 人（編集できる人）にだけ出すので、目次からも外す。ラベルが表示言語に従うよう、呼ぶたびに作る。
 */
export function modelVersionSections({ canPromote }: { canPromote: boolean }): PageSection[] {
  return [
    { id: ids.summary, label: text.modelVersionSummary },
    { id: ids.lineage, label: text.lineage },
    { id: ids.trainingSource, label: trainingText.trainingSource },
    { id: ids.automation, label: text.modelVersionAutomation },
    { id: ids.evaluationResults, label: text.evaluationResults },
    { id: ids.evaluationComparison, label: evaluationText.evaluationComparison },
    ...(canPromote ? [{ id: ids.promotionCheck, label: text.promotionCheck }] : []),
    { id: ids.promotionEvaluations, label: text.versionPromotionEvaluations },
    { id: ids.comments, label: commentsText.comments },
  ];
}
