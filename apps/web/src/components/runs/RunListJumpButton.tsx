import type { RefObject } from 'react';
import { ArrowDown } from 'lucide-react';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/**
 * 図を越えてRunの一覧へ移るボタン。スマートフォンでは図の領域が画面の大半を取り、その中をスクロール
 * しても図が続くので、一覧へは指でたどるより押して移るほうが早い。移った先にフォーカスも移し、
 * キーボードや読み上げでもそこから続けられるようにする。
 */
export function RunListJumpButton({ target }: { target: RefObject<HTMLElement | null> }) {
  useLocale();
  return (
    <button
      type="button"
      className="button small"
      onClick={() => {
        target.current?.scrollIntoView({ block: 'start' });
        target.current?.focus({ preventScroll: true });
      }}
    >
      <ArrowDown size={14} aria-hidden />
      {text.jumpToRunList}
    </button>
  );
}
