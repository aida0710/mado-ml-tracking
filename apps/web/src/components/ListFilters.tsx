import type { ReactNode } from 'react';
import { Search } from 'lucide-react';

// 一覧の上の絞り込みの帯。どの一覧もこの部品で組み、検索欄・選択欄・チェックボックスの見た目と
// 操作をそろえる（デザインシステムの.toolbar・.toolbar-search・.toolbar-item）。検索欄は入力した
// そばから絞り込む。サーバーで探す一覧は、呼び出し側が入力の止まるのを待って（useSettledValue）
// 問い合わせる。

export function ListFilterBar({
  label,
  className = '',
  children,
}: {
  /** 読み上げで帯を指す名前（「ユーザーの絞り込み」など）。 */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`toolbar ${className}`.trim()} role="search" aria-label={label}>
      {children}
    </div>
  );
}

export function ListFilterSearch({
  label,
  value,
  onChange,
  placeholder = label,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="toolbar-search">
      <Search size={16} aria-hidden />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export interface ListFilterOption<T extends string> {
  value: T;
  label: string;
}

/** 帯の中の選択欄。項目の名前を選択欄の左に出す。`value`の空文字は「すべて」。 */
export function ListFilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | '';
  options: readonly ListFilterOption<T | ''>[];
  onChange: (value: T | '') => void;
}) {
  return (
    <label className="toolbar-item">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T | '')}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ListFilterCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="toolbar-item">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
