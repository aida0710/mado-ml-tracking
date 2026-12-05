import { CopyButton } from './CopyButton';

/**
 * ほかの場所に貼り付ける値（ID、コマンド、公開鍵、webhookのsecret）と、それを正確にコピーする
 * ボタン。IDは長く、ダブルクリックでは一部しか選択されないため。
 * `compact`はページの見出しの下で使う。ボタンをアイコンだけにし、値と同じ行から離さない。
 */
export function CopyableValue({ value, label, compact = false }: { value: string; label?: string; compact?: boolean }) {
  return (
    <div className="copyable-value">
      {label && <span className="copyable-value-label">{label}</span>}
      <span className="copyable-value-body">
        <code>{value}</code>
        <CopyButton value={value} iconOnly={compact} />
      </span>
    </div>
  );
}
