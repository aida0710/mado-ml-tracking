import { describe, expect, it } from 'vitest';
import { DISTRIBUTION_QUERY_MAX_SOURCES, type DistributionChartPanelConfig } from '@mmt/contracts';
import { createDistributionPanelConfig, createLinePanelConfig } from './chartPanelLayout';
import { planDistributionRequest, planDistributionRequests } from './distributionPanelRequests';

const panel = (changes: Partial<DistributionChartPanelConfig> = {}): DistributionChartPanelConfig => ({
  ...createDistributionPanelConfig('language_hours'),
  id: 'd',
  layout: { x: 0, y: 0, w: 6, h: 3 },
  ...changes,
});
const runIds = ['r1', 'r2'];
const search = { filter: "params.lang = 'ja'" };

describe('planDistributionRequest', () => {
  it('Runごとの棒は上限までのRunの最新の分布を頼む', () => {
    const many = Array.from({ length: DISTRIBUTION_QUERY_MAX_SOURCES + 3 }, (_, index) => `r${index}`);
    const plan = planDistributionRequest(panel(), { runIds: many, search }, true);
    expect(plan).toMatchObject({ kind: 'query', request: { key: 'language_hours', combine: 'none' } });
    expect(plan?.kind === 'query' && plan.request.runIds).toHaveLength(DISTRIBUTION_QUERY_MAX_SOURCES);
  });

  it('まとめるパネルは検索全体をまとめ、グループ化はできる場所でだけ送る', () => {
    const grouped = panel({ combine: 'mean', groupBy: { kind: 'tag', key: 'dataset' } });
    expect(planDistributionRequest(grouped, { runIds, search }, true)).toMatchObject({
      request: { search, combine: 'mean', groupBy: { kind: 'tag', key: 'dataset' } },
    });
    const single = planDistributionRequest(grouped, { runIds: ['r1'] }, false);
    expect(single?.kind === 'query' && single.request).toEqual({ runIds: ['r1'], key: 'language_hours', combine: 'mean' });
  });

  it('推移はRunが1つのときだけその記録を頼む', () => {
    expect(planDistributionRequest(panel({ display: 'lines' }), { runIds: ['r1'] }, false)).toMatchObject({
      kind: 'history',
      runId: 'r1',
      key: 'language_hours',
    });
    expect(planDistributionRequest(panel({ display: 'lines' }), { runIds }, false)).toBeNull();
  });

  it('対象のRunが無ければ頼まない', () => {
    expect(planDistributionRequest(panel(), { runIds: [] }, true)).toBeNull();
  });
});

describe('planDistributionRequests', () => {
  it('同じ要求のパネルは1つの要求を共有し、線のパネルは含めない', () => {
    const line = { ...createLinePanelConfig(['loss']), id: 'l', layout: { x: 0, y: 0, w: 4, h: 2 } };
    const plans = planDistributionRequests(
      [panel({ id: 'a' }), panel({ id: 'b', sort: 'label', valueMode: 'share' }), panel({ id: 'c', combine: 'sum' }), line],
      { runIds },
      true,
    );
    expect(plans.map((plan) => plan.kind === 'query' && plan.request.combine)).toEqual(['none', 'sum']);
  });
});
