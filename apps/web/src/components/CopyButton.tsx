import { Check, Copy } from 'lucide-react';
import { useCopyFeedback } from '../hooks/useCopyFeedback';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * `value`をコピーする。押した後COPY_FEEDBACK_MSの間だけ、名前の代わりに結果（コピーしました・
 * コピーできませんでした）を出す。`label`はダイアログにコピーのボタンが2つ以上あるとき（トークンと設定の
 * 例）に何をコピーするかを示し、無ければ「コピー」。`iconOnly`では名前と結果を読み上げ用にだけ出す。
 */
export function CopyButton({ value, label = text.copy, iconOnly = false }: { value: string; label?: string; iconOnly?: boolean }) {
  useLocale();
  const { copied, copy } = useCopyFeedback();
  const shownLabel = copied === null ? label : copied ? text.copied : text.copyFailed;
  return (
    <button
      type="button"
      className={iconOnly ? 'button small copy-button-icon-only' : 'button small'}
      {...(iconOnly ? { 'aria-label': shownLabel, title: shownLabel } : {})}
      onClick={() => void copy(value)}
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      {!iconOnly && shownLabel}
    </button>
  );
}
