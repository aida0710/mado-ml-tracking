import { useId, type ReactNode } from 'react';
import { RequiredMark } from './RequiredMark';

/**
 * 手で組んだフォームの、ラベル付きの入力（別の欄に依存する欄など、FormFieldsで表せないもの）。
 * `children`は、ラベルが指すidと、説明があればそれを一緒に読み上げるためのidで入力を描く。
 */
export function LabeledField({
  label,
  required = false,
  invalid = false,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  /** 入力が受け付けられないとき。欄の枠を赤くする（.field.invalid）。理由の文は呼び出し側が出す。 */
  invalid?: boolean;
  hint?: string;
  children: (id: string, hintId: string | undefined) => ReactNode;
}) {
  const id = useId();
  const hintId = useId();
  return (
    <div className={invalid ? 'field invalid' : 'field'}>
      <label htmlFor={id}>
        {label}
        {required && <RequiredMark />}
      </label>
      {children(id, hint ? hintId : undefined)}
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}
