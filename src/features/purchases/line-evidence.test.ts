import { describe, expect, it } from 'vitest';

import { deliveryEvidenceOpen, type EvidenceLine } from './line-evidence';

const NOW = Date.parse('2026-10-31T12:00:00Z');
const FUTURE = '2026-11-03T12:00:00Z';
const PAST = '2026-10-30T12:00:00Z';

describe('deliveryEvidenceOpen (BE-158: kanıt yalnız açık kalemde yenilenir)', () => {
  it.each<[EvidenceLine, boolean]>([
    [{ fulfillment_status: 'marked', dispute_window_ends_at: FUTURE }, true],
    [{ fulfillment_status: 'marked' }, true],
    [{ fulfillment_status: 'disputed', dispute_window_ends_at: PAST }, true],
    [{ fulfillment_status: 'marked', dispute_window_ends_at: PAST }, false],
    [{ fulfillment_status: 'marked', dispute_window_ends_at: FUTURE, paid_out_at: PAST }, false],
    [{ fulfillment_status: 'disputed', paid_out_at: PAST }, false],
    [{ fulfillment_status: 'fulfilled' }, false],
    [{ fulfillment_status: 'pending' }, false],
    [{ fulfillment_status: 'cancelled' }, false],
  ])('%j → %s', (line, open) => {
    expect(deliveryEvidenceOpen(line, NOW)).toBe(open);
  });
});
