import type { ReactNode } from 'react';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

/**
 * cursorで進むページ送り。総数が分からないので、ページ番号と、最初・前・次のページへの移動を出す。
 * `summary`には、1ページの件数など表ごとの説明を置く。
 */
export function CursorPagination({
  summary,
  pageNumber,
  hasNextPage,
  onFirst,
  onPrevious,
  onNext,
}: {
  summary: ReactNode;
  pageNumber: number;
  hasNextPage: boolean;
  onFirst: () => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  useLocale();
  const isFirstPage = pageNumber === 1;
  return (
    <div className="table-footer">
      <span>{summary}</span>
      <span>
        {textTemplates.pageNumber(pageNumber)}
        <button className="icon-button" disabled={isFirstPage} aria-label={text.firstPage} onClick={onFirst}>
          «
        </button>
        <button
          className="icon-button"
          disabled={isFirstPage}
          aria-label={text.previousPage}
          onClick={onPrevious}
        >
          ‹
        </button>
        <button className="icon-button" disabled={!hasNextPage} aria-label={text.nextPage} onClick={onNext}>
          ›
        </button>
      </span>
    </div>
  );
}
