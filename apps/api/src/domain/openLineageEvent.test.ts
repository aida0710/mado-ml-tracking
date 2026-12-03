import { describe, expect, it } from 'vitest';
import { runNameOf, type OpenLineageRunEvent } from './openLineageEvent.js';

function eventStartingAt(nominalStartTime?: string): OpenLineageRunEvent {
  return {
    eventType: 'START',
    eventTime: '2026-11-05T01:00:00+09:00',
    producer: 'https://example.com/producer',
    schemaURL: 'https://openlineage.io/spec/2-0-2/OpenLineage.json#/$defs/RunEvent',
    run: {
      runId: '00000000-0000-4000-8000-000000000000',
      facets: nominalStartTime ? { nominalTime: { nominalStartTime } } : {},
    },
    job: { namespace: 'audio-ingest', name: 'ingest.podcasts' },
    inputs: [],
    outputs: [],
  };
}

describe('OpenLineageのRunの名前', () => {
  it('予定の時刻が0時ちょうどなら日付だけを付ける', () => {
    expect(runNameOf(eventStartingAt('2026-11-05T00:00:00+09:00'))).toBe('ingest.podcasts 2026-11-05');
    expect(runNameOf(eventStartingAt('2026-11-05T00:00:00.000Z'))).toBe('ingest.podcasts 2026-11-05');
  });
  it('0時でない予定の時刻はそのまま付け、無ければJobの名前だけ', () => {
    expect(runNameOf(eventStartingAt('2026-11-05T06:30:00+09:00'))).toBe(
      'ingest.podcasts 2026-11-05T06:30:00+09:00',
    );
    expect(runNameOf(eventStartingAt())).toBe('ingest.podcasts');
  });
});
