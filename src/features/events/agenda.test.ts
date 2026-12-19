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
  const now = Date.parse('2026-12-01T21:00:00Z'); // 2 Aralık, 00.00 TSİ

  it('başlangıç yoksa bugünden 14 gün; alt sınır gönderilmez (sürmekte olanlar gelir)', () => {
    expect(agendaWindow({}, 1, now)).toEqual({ now, to: '2026-12-15', bounded: false });
    expect(agendaWindow({ from: '2026-12-02', to: '2026-12-02' }, 1, now)).toEqual({
      now,
      to: '2026-12-02',
      bounded: true,
    });
    expect(WINDOW_DAYS).toBe(14);
  });

  it('"Daha fazla göster" pencereyi 14 gün uzatır', () => {
    expect(agendaWindow({}, 2, now).to).toBe('2026-12-29');
  });

  it('kullanıcının başlangıcından sayılır; bitişi pencerede kalırsa pencere orada biter', () => {
    expect(agendaWindow({ from: '2026-12-05', to: '2026-12-07' }, 1, now)).toEqual({
      now,
      from: '2026-12-05',
      to: '2026-12-07',
      bounded: true,
    });
  });

  it('bitiş pencereden sonraysa pencere kesilir, devam yoklaması bitişe kadar', () => {
    expect(agendaWindow({ from: '2026-12-01', to: '2027-01-31' }, 1, now)).toEqual({
      from: '2026-12-01',
      to: '2026-12-14',
      bounded: false,
      limit: '2027-01-31',
    });
  });

  it('yalnız geçmiş bitişi verildiğinde tarihe göre arar, yalnız gelecek bitişinde bitenleri dışlar', () => {
    expect(agendaWindow({ to: '2026-12-01' }, 1, now)).toEqual({ to: '2026-12-01', bounded: true });
    expect(agendaWindow({ to: '2026-12-03' }, 1, now)).toEqual({
      now,
      to: '2026-12-03',
      bounded: true,
    });
  });
});

describe('groupByDay', () => {
  const now = Date.parse('2026-12-02T08:00:00Z');

  it('gün Türkiye saatinde; sürmekte olan etkinlik "Bugün"ün altına girer', () => {
    const events = sortEventCards([
      card('gece', '2026-12-02T21:30:00Z'), // 00:30 ertesi gün (Türkiye)
      card('bugun', '2026-12-02T09:00:00Z'),
      card('dun', '2026-12-01T08:00:00Z', { kind: 'imported', endsAt: '2026-12-02T08:00:01Z' }),
      card('bitti', '2026-12-01T08:00:00Z', { endsAt: '2026-12-02T08:00:00Z' }),
      card('eskiden', '2026-11-28T08:00:00Z', { endsAt: '2026-11-28T10:00:00Z' }),
      card('bitissiz', '2026-12-01T08:00:00Z', { kind: 'imported' }),
    ]);
    expect(
      groupByDay(events, now).map(({ day, events }) => [day, events.map((e) => e.id)]),
    ).toEqual([
      ['2026-12-02', ['dun', 'bugun']],
      ['2026-12-03', ['gece']],
    ]);
    expect(groupByDay(events, now)[0]?.events[0]).toMatchObject({ id: 'dun', ongoing: true });
    expect(groupByDay(events).map(({ day }) => day)).toEqual([
      '2026-11-28',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]);
  });
});

describe('readEventListFilters', () => {
  const now = Date.parse('2026-12-02T10:00:00Z'); // Çarşamba

  it('elle seçilen gün eski çipi kaldırır, arama kalır', () => {
    const { filters, preset } = readEventListFilters(
      { tarih: 'hafta-sonu', baslangic: '2026-11-01', bitis: '2026-11-30', ara: 'go' },
      now,
      'Europe/Istanbul',
    );
    expect(preset).toBeUndefined();
    expect(filters).toEqual({ q: 'go', starts_from: '2026-11-01', starts_to: '2026-11-30' });
  });

  it('boş veya geçersiz gün alanı çipi değiştirmez', () => {
    expect(
      readEventListFilters(
        { tarih: 'hafta-sonu', baslangic: '', bitis: '2026-11-31' },
        now,
        'Europe/Istanbul',
      ),
    ).toEqual({
      preset: 'hafta-sonu',
      filters: { starts_from: '2026-12-05', starts_to: '2026-12-06' },
    });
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
