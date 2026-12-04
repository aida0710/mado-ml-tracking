import { describe, expect, it } from 'vitest';
import { createTaskValues } from './taskInput';
import { taskFormFields } from './taskFormFields';
import { computeTarget, executionCatalog } from '../../tests/fixtures/execution';
import { text } from '../i18n/catalog';

const values = { ...createTaskValues(), codeVersionId: 'code-v1' };
const targetField = (launchOnly: boolean) =>
  taskFormFields({ values, catalog: executionCatalog, targets: [computeTarget], launchOnly }).find(
    (field) => field.name === 'targetId',
  );

describe('Taskのフォームのコンピュータの欄', () => {
  it('Taskの作成・編集では任意で、空の選択肢は「指定なし」', () => {
    const field = targetField(false);
    expect(field?.required).toBe(false);
    expect(field?.options?.[0]?.label).toBe(text.none);
  });

  it('Taskからの起動では必須で、空の選択肢は「選択してください」', () => {
    const field = targetField(true);
    expect(field?.required).toBe(true);
    expect(field?.options?.[0]?.label).toBe(text.selectPrompt);
  });
});
