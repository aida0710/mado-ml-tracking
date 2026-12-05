import type { FormField, FormValues, SelectOption } from '../types/form';
import { getFieldValue } from './formValues';
import { text } from '../i18n/catalog';

/**
 * 必須の選択欄の先頭に置く空の選択肢。任意の欄の「指定なし」と違い、選ぶまで保存できないことを
 * 選ぶ前から示す。状態が空の間は必ずこの選択肢を残す（無いと、ブラウザは先頭の候補を選んだように
 * 描くが、フォームの値は空のまま送られる）。
 */
export const withSelectPrompt = (options: SelectOption[]): SelectOption[] => [
  { value: '', label: text.selectPrompt },
  ...options,
];

function soleCandidate(field: FormField, values: FormValues): string | undefined {
  if (field.type !== 'select' || !field.required) return undefined;
  if (field.visible && !field.visible(values)) return undefined;
  if (getFieldValue(values, field.name) !== '') return undefined;
  const [candidate, ...others] = (field.options ?? []).filter((option) => option.value !== '');
  return candidate && others.length === 0 ? candidate.value : undefined;
}

/**
 * 必須の選択欄のうち、まだ空で、選べる候補が1つだけのものにその候補を入れる。選び直す手間を省き、
 * 1つしか無いものを「選択してください」のまま残さない。入っている値（編集・複製したもの）は変えない。
 * 何も入れなかったときは`values`をそのまま返す。
 */
export function selectSoleCandidates(fields: readonly FormField[], values: FormValues): FormValues {
  let selected = values;
  for (const field of fields) {
    const candidate = soleCandidate(field, selected);
    if (candidate !== undefined) selected = { ...selected, [field.name]: candidate };
  }
  return selected;
}

/**
 * 候補が1つの欄を埋めたことで、それに依存する欄（コードバージョン → コンピュータ）の候補も1つに
 * なることがある。`fieldsOf`で欄を作り直しながら、埋めるものが無くなるまで繰り返す。
 * 1回ごとに空の欄が1つ以上埋まり、埋めた欄は空に戻さないので、欄の数より多くは繰り返さない。
 */
export function settleSoleCandidates(
  fieldsOf: (values: FormValues) => readonly FormField[],
  values: FormValues,
): FormValues {
  let current = values;
  for (;;) {
    const next = selectSoleCandidates(fieldsOf(current), current);
    if (next === current) return current;
    current = next;
  }
}
