import { describe, expect, it } from 'vitest';
import { sourceRunLinkId, upstreamRunLinkId } from './automationExecutionLinks';

describe('自動実行の行に添えるRunのリンク', () => {
  it('学習完了待ちの行には学習のRunへのリンクを出す', () => {
    expect(sourceRunLinkId({ status: 'pending', error: null, sourceRunId: 'training' })).toBe(
      'training',
    );
  });

  it('学習のRunが原因で起動しなかった行には学習のRunへのリンクを出す', () => {
    expect(
      sourceRunLinkId({
        status: 'skipped',
        error: 'source_run_unsuccessful: run failed',
        sourceRunId: 'training',
      }),
    ).toBe('training');
  });

  it('起動した行と、上流が原因で起動しなかった行には学習のRunへのリンクを出さない', () => {
    expect(sourceRunLinkId({ status: 'queued', error: null, sourceRunId: 'training' })).toBeNull();
    expect(
      sourceRunLinkId({
        status: 'skipped',
        error: 'upstream_unsuccessful: upstream failed',
        sourceRunId: 'training',
      }),
    ).toBeNull();
  });

  it('上流の実行のRunが同じ表に出ていれば、上流のRunへのリンクを出さない', () => {
    expect(
      upstreamRunLinkId({ triggerRunId: 'inference-run' }, [
        { runId: 'inference-run' },
        { runId: 'evaluation-run' },
      ]),
    ).toBeNull();
  });

  it('上流の実行が絞り込みで表に無ければ、上流のRunへのリンクを出す', () => {
    expect(
      upstreamRunLinkId({ triggerRunId: 'inference-run' }, [{ runId: 'evaluation-run' }]),
    ).toBe('inference-run');
  });

  it('最初の段の実行には上流のRunへのリンクを出さない', () => {
    expect(upstreamRunLinkId({ triggerRunId: null }, [])).toBeNull();
  });
});
