import { describe, expect, it } from 'vitest';
import type { CodeVersion } from '@mmt/contracts';
import { buildCatalogOptions } from './catalogOptions';
import { clearedChoicesAfterSettle, settleLaunchValues } from './launchFormSoleChoices';
import { initialLaunchValues } from './launchFormValues';
import { computeTarget, dockerCodeVersion, executionCatalog } from '../../tests/fixtures/execution';

const pythonTrainingCode: CodeVersion = {
  ...dockerCodeVersion,
  id: 'python-train',
  runtime: { kind: 'python' },
  taskTypes: ['training'],
};
const candidates = {
  codeVersions: [dockerCodeVersion, pythonTrainingCode],
  modelVersions: [],
  targets: [computeTarget],
};
const options = buildCatalogOptions({
  ...executionCatalog,
  codeVersions: [dockerCodeVersion, pythonTrainingCode],
});

describe('ジョブを起動するフォームの、候補が1つの必須の選択', () => {
  it('Experiment・種別に合うコード・そのRuntimeを持つコンピュータが1つずつなら、開いたときに選んである', () => {
    const values = settleLaunchValues({ values: initialLaunchValues(undefined), candidates, options });
    expect(values).toMatchObject({
      experimentId: executionCatalog.experiments[0]?.id,
      codeVersionId: dockerCodeVersion.id,
      targetId: computeTarget.id,
    });
  });

  it('種別に合うコードが2つあれば、コードもそれに依存するコンピュータも空のまま残す', () => {
    const anotherInference = { ...dockerCodeVersion, id: 'code-v2' };
    const values = settleLaunchValues({
      values: initialLaunchValues(undefined),
      candidates: { ...candidates, codeVersions: [dockerCodeVersion, anotherInference] },
      options: buildCatalogOptions({ ...executionCatalog, codeVersions: [dockerCodeVersion, anotherInference] }),
    });
    expect(values).toMatchObject({ codeVersionId: '', targetId: '' });
  });
});

describe('外した選択の知らせ', () => {
  it('外したあと候補が1つで選び直したコードは、「外した」と伝えない', () => {
    const cleared = clearedChoicesAfterSettle({
      cleared: ['codeVersion'],
      previous: { codeVersionId: dockerCodeVersion.id, gpuIds: [] },
      settled: { codeVersionId: pythonTrainingCode.id, gpuIds: [] },
    });
    expect(cleared).toEqual([]);
  });

  it('選び直せなかったものは、そのまま伝える', () => {
    const cleared = clearedChoicesAfterSettle({
      cleared: ['codeVersion'],
      previous: { codeVersionId: dockerCodeVersion.id },
      settled: { codeVersionId: '' },
    });
    expect(cleared).toEqual(['codeVersion']);
  });

  it('コンピュータを選び直したときは、前のコンピュータで選んでいたGPUが外れたことを伝える', () => {
    const cleared = clearedChoicesAfterSettle({
      cleared: ['target'],
      previous: { targetId: 'docker-only', gpuIds: ['0'] },
      settled: { targetId: computeTarget.id, gpuIds: [] },
    });
    expect(cleared).toEqual(['gpus']);
  });
});
