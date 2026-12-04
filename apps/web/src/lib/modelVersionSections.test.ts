import { describe, expect, it } from 'vitest';
import { MODEL_VERSION_SECTION_IDS, modelVersionSections } from './modelVersionSections';

describe('モデルバージョンの画面の目次', () => {
  it('昇格できる人には、すべての節をページの並びのとおりに出す', () => {
    expect(modelVersionSections({ canPromote: true }).map((section) => section.id)).toEqual(
      Object.values(MODEL_VERSION_SECTION_IDS),
    );
  });

  it('昇格できない人には、出さない昇格の判定の節を目次にも出さない', () => {
    const ids = modelVersionSections({ canPromote: false }).map((section) => section.id);
    expect(ids).not.toContain(MODEL_VERSION_SECTION_IDS.promotionCheck);
    expect(ids).toHaveLength(Object.keys(MODEL_VERSION_SECTION_IDS).length - 1);
  });
});
