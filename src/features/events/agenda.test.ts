import { describe, expect, it } from 'vitest';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';

import { agendaWindow, groupByDay, MAX_WINDOWS, readWindowCount, WINDOW_DAYS } from './agenda';
import { sortEventCards } from '@/features/public/event-cards';
import { readEventListFilters } from './filters';

const card = (id: string, startsAt: string, over: Partial<EtkinlikKartiVerisi> = {}) =>
  ({
    id,
    kind: 'koro',
    href: `/etkinlikler/${id}`,
    title: id,
    startsAt,
    timeZone: 'Europe/Istanbul',
    ...over,
  }) satisfies EtkinlikKartiVerisi;

describe('readWindowCount', () => {
  it('1..26 tamsayı; yok, geçersiz ya da sınır dışıysa kırpılır', () => {
    expect(readWindowCount({})).toBe(1);
    expect(readWindowCount({ pencere: '3' })).toBe(3);
    expect(readWindowCount({ pencere: ['2', '5'] })).toBe(2);
    expect(readWindowCount({ pencere: '0' })).toBe(1);
    expect(readWindowCount({ pencere: '-2' })).toBe(1);
    expect(readWindowCount({ pencere: '2.5' })).toBe(1);
    expect(readWindowCount({ pencere: '999' })).toBe(MAX_WINDOWS);
    expect(readWindowCount({ pencere: '1e3' })).toBe(1);
  });
});

describe('agendaWindow', () => {
  const today = '2026-12-02';

  it('başlangıç yoksa bugünden 14 gün; alt sınır gönderilmez (sürmekte olanlar gelir)', () => {
    expect(agendaWindow({}, 1, today)).toEqual({ to: '2026-12-15', bounded: false });
    expect(WINDOW_DAYS).toBe(14);
  });

  it('"Daha fazla göster" pencereyi 14 gün uzatır', () => {
    expect(agendaWindow({}, 2, today).to).toBe('2026-12-29');
  });

  it('kullanıcının başlangıcından sayılır; bitişi pencerede kalırsa pencere orada biter', () => {
    expect(agendaWindow({ from: '2026-12-05', to: '2026-12-07' }, 1, today)).toEqual({
      from: '2026-12-05',
      to: '2026-12-07',
      bounded: true,
    });
  });

  it('bitiş pencereden sonraysa pencere kesilir, devam yoklaması bitişe kadar', () => {
    expect(agendaWindow({ from: '2026-12-01', to: '2027-01-31' }, 1, today)).toEqual({
      from: '2026-12-01',
      to: '2026-12-14',
      bounded: false,
      limit: '2027-01-31',
    });
  });
});

describe('groupByDay', () => {
  const today = '2026-12-02';

  it('gün Türkiye saatinde; sürmekte olan etkinlik "Bugün"ün altına girer', () => {
    const events = sortEventCards([
      card('gece', '2026-12-02T21:30:00Z'), // 00:30 ertesi gün (Türkiye)
      card('bugun', '2026-12-02T09:00:00Z'),
      card('dun', '2026-12-01T08:00:00Z', { kind: 'imported' }),
    ]);
    expect(
      groupByDay(events, today).map(({ day, events }) => [day, events.map((e) => e.id)]),
    ).toEqual([
      ['2026-12-02', ['dun', 'bugun']],
      ['2026-12-03', ['gece']],
    ]);
  });
});

describe('readEventListFilters', () => {
  const now = Date.parse('2026-12-02T10:00:00Z'); // Çarşamba

  it('tarih çipi gün aralığına çevrilir ve gün alanlarından önce gelir', () => {
    const { filters, preset } = readEventListFilters(
      { tarih: 'hafta-sonu', baslangic: '2026-11-01', bitis: '2026-11-30', ara: 'go' },
      now,
      'Europe/Istanbul',
    );
    expect(preset).toBe('hafta-sonu');
    expect(filters).toMatchObject({ q: 'go', starts_from: '2026-12-05', starts_to: '2026-12-06' });
  });

  it('bilinmeyen çip yok sayılır, gün alanları geçerli kalır', () => {
    const { filters, preset } = readEventListFilters(
      { tarih: 'gecen-yil', baslangic: '2026-11-01' },
      now,
      'Europe/Istanbul',
    );
    expect(preset).toBeUndefined();
    expect(filters).toEqual({ starts_from: '2026-11-01' });
  });
});
