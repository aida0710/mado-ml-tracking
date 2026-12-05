import { describe, expect, it } from 'vitest';
import type { FormField, FormValues } from '../types/form';
import { selectSoleCandidates, settleSoleCandidates, withSelectPrompt } from './requiredSelect';
import { text } from '../i18n/catalog';

const experiment = { value: 'experiment-1', label: '音声合成の学習' };
const otherExperiment = { value: 'experiment-2', label: 'データ準備' };

function requiredSelect(name: string, options: FormField['options'], extra: Partial<FormField> = {}): FormField {
  return { name, label: name, type: 'select', required: true, options: withSelectPrompt(options ?? []), ...extra };
}

describe('必須の選択欄の空の選択肢', () => {
  it('「指定なし」ではなく、選ぶまで保存できないと分かる「選択してください」を先頭に置く', () => {
    expect(withSelectPrompt([experiment])).toEqual([{ value: '', label: text.selectPrompt }, experiment]);
    expect(text.selectPrompt).not.toBe(text.none);
  });
});

describe('候補が1つの必須の選択欄', () => {
  it('空の欄にその候補を入れる', () => {
    const values = selectSoleCandidates([requiredSelect('experimentId', [experiment])], { experimentId: '' });
    expect(values.experimentId).toBe(experiment.value);
  });

  it('候補が2つ以上なら空のまま残し、利用者に選ばせる', () => {
    const values: FormValues = { experimentId: '' };
    expect(selectSoleCandidates([requiredSelect('experimentId', [experiment, otherExperiment])], values)).toBe(values);
  });

  it('既に入っている値（編集・複製したもの）は変えない', () => {
    const values: FormValues = { experimentId: 'experiment-old' };
    expect(selectSoleCandidates([requiredSelect('experimentId', [experiment])], values)).toBe(values);
  });

  it('任意の欄と、出ていない欄には入れない', () => {
    const optional: FormField = { name: 'modelVersionId', label: 'model', type: 'select', options: [experiment] };
    const hidden = requiredSelect('upstreamRuleId', [experiment], { visible: () => false });
    const values: FormValues = { modelVersionId: '', upstreamRuleId: '' };
    expect(selectSoleCandidates([optional, hidden], values)).toBe(values);
  });

  it('入れた値で候補が1つになった次の欄（コード → コンピュータ）も続けて入れる', () => {
    const fieldsOf = (values: FormValues): FormField[] => [
      requiredSelect('codeVersionId', [{ value: 'code-1', label: 'code / v1' }]),
      requiredSelect('targetId', values.codeVersionId ? [{ value: 'target-1', label: 'CPU' }] : []),
    ];
    expect(settleSoleCandidates(fieldsOf, { codeVersionId: '', targetId: '' })).toEqual({
      codeVersionId: 'code-1',
      targetId: 'target-1',
    });
  });
});
