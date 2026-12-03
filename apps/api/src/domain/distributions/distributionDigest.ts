import { createHash } from 'node:crypto';
import type { DistributionContent } from '@mmt/contracts';
import { canonicalJson } from '../canonicalJson.js';
import type { DistributionInputShape } from './distributionValidation.js';

/** 省いた値を既定で埋めた記録の中身。digestと保存はこの形から作る。 */
export interface NormalizedDistribution {
  key: string;
  unit: string | null;
  content: DistributionContent;
}

/** `valueType`を省けば量（amount）、`unit`を省けばnull。 */
export function normalizeDistributionInput(item: DistributionInputShape): NormalizedDistribution {
  const unit = item.unit ?? null;
  if (item.kind === 'categorical')
    return {
      key: item.key,
      unit,
      content: {
        kind: 'categorical',
        valueType: item.valueType ?? 'amount',
        categories: item.categories.map(({ label, value }) => ({ label, value })),
      },
    };
  return {
    key: item.key,
    unit,
    content: { kind: 'histogram', edges: [...item.edges], values: [...item.values] },
  };
}

/**
 * 記録の内容（kind・valueType・unit・content）のsha256。同じ記録先への再送が同じ内容かを、
 * 保存済みの行のdigestと比べて決める。keyとstepは記録先なので含めず、timestampは比べない。
 */
export function distributionContentDigest(distribution: Omit<NormalizedDistribution, 'key'>): string {
  return createHash('sha256')
    .update(canonicalJson({ unit: distribution.unit, ...distribution.content }))
    .digest('hex');
}
