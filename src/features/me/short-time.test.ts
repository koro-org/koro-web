import { describe, expect, it } from 'vitest';

import { shortTime } from './short-time';

const now = new Date('2026-12-16T12:00:00Z');

describe('kısa göreli zaman (WEB-111)', () => {
  it('dakika, saat, gün, tarih', () => {
    expect(shortTime('2026-12-16T11:59:40Z', now)).toEqual({ unit: 'now' });
    expect(shortTime('2026-12-16T11:15:00Z', now)).toEqual({ unit: 'minutes', count: 45 });
    expect(shortTime('2026-12-16T09:00:00Z', now)).toEqual({ unit: 'hours', count: 3 });
    expect(shortTime('2026-12-15T10:00:00Z', now)).toEqual({ unit: 'days', count: 1 });
    expect(shortTime('2026-11-24T10:00:00Z', now)).toEqual({
      unit: 'date',
      date: new Date('2026-11-24T10:00:00Z'),
    });
  });
});
