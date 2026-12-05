import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

/** 一覧の下の、並べている件数と続きを開くボタン。全部が並んでいるときは何も出さない。 */
export function ListWindowFooter({
  shownCount,
  matchedCount,
  onShowMore,
}: {
  shownCount: number;
  matchedCount: number;
  onShowMore: () => void;
}) {
  useLocale();
  if (shownCount >= matchedCount) return null;
  return (
    <div className="list-window-footer">
      <span className="muted">{textTemplates.listShownCount(shownCount, matchedCount)}</span>
      <button type="button" className="button small" onClick={onShowMore}>
        {text.loadMore}
      </button>
    </div>
  );
}
