import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { RequiredMark } from './RequiredMark';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

export interface ChoiceOption {
  value: string;
  label: string;
}

/**
 * ラベル付きで、キーボードで操作でき、長いバージョン名も収まるリストボックス。値がどの選択肢でも
 * ない間は`placeholder`（既定は必須の選択欄と同じ「選択してください」）を表示する。見た目は
 * 標準の選択欄にそろえ、同じフォームに並んでも別の種類の部品に見せない。
 */
export function ChoiceField({
  label,
  value,
  options,
  placeholder = text.selectPrompt,
  onChange,
  disabled = false,
  required = false,
}: {
  label: string;
  value: string;
  options: ChoiceOption[];
  placeholder?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** ラベルに必須の印を付け、読み上げにも必須と伝える。値の検査はフォームの側がする。 */
  required?: boolean;
}) {
  useLocale();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.find((option) => option.value === value);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, id]);
  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div
      className="field choice-field"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <span id={`${id}-label`}>
        {label}
        {required && <RequiredMark />}
      </span>
      <button
        type="button"
        className="choice-trigger"
        ref={trigger}
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-haspopup="listbox"
        aria-required={required || undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => {
          setActive(
            Math.max(
              0,
              options.findIndex((option) => option.value === value),
            ),
          );
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            if (!open) return;
            // 閉じるのは一覧だけ。周りのダイアログに、このキーで自分を閉じさせない。
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            return;
          }
          if (event.key === 'Tab') {
            setOpen(false);
            return;
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            setActive((index) =>
              !open
                ? Math.max(
                    0,
                    options.findIndex((option) => option.value === value),
                  )
                : Math.max(
                    0,
                    Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
                  ),
            );
          } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            setActive(event.key === 'Home' ? 0 : options.length - 1);
          } else if ((event.key === 'Enter' || event.key === ' ') && open) {
            event.preventDefault();
            const option = options[active];
            if (option) choose(option.value);
          }
        }}
      >
        <span>{selected?.label ?? placeholder}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <ul
          id={`${id}-options`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="choice-options"
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={option.value === value}
              className={active === index ? 'active' : ''}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option.value)}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
