import { describe, expect, it } from 'vitest';

import type { EventCardDTO } from '@/lib/api/generated/model';

import {
  calendarHref,
  calendarQuery,
  calendarWindow,
  groupByDay,
  moveDay,
  readAnchor,
  readCalendarParams,
  toCalendarEvent,
  viewDate,
} from './model';

const UNI = '0192f0a4-2222-7000-8000-000000000001';
const EVENT = '0192f0a4-3333-7000-8000-000000000001';

function card(over: Partial<EventCardDTO> = {}): EventCardDTO {
  return {
    category: 'career',
    display_timezone: 'Europe/Istanbul',
    ends_at: '2026-12-15T18:00:00Z',
    event_id: EVENT,
    format: 'in_person',
    org: { kind: 'club', name: 'Robotik Kulübü', org_id: UNI, slug: 'robotik' },
    registration_mode: 'auto',
    requires_registration: true,
    shareable_by_others: true,
    slug: 'kariyer-gunu',
    starts_at: '2026-12-15T09:00:00Z',
    status: 'published',
    targetable: true,
    title: 'Kariyer Günü',
    visibility: 'public',
    ...over,
  } as EventCardDTO;
}

describe('şirket takvimi modeli (WEB-186)', () => {
  it('adres: geçersiz değerler yok sayılır, görünüm varsayılanı Ay, tarih yoksa bugün', () => {
    expect(readCalendarParams({}, '2026-12-21')).toEqual({
      view: 'ay',
      anchor: '2026-12-21',
      filters: {},
    });
    expect(
      readCalendarParams(
        {
          gorunum: 'hafta',
          tarih: '2027-01',
          universite: UNI,
          kategori: 'career',
          bicim: 'online',
          kulup: 'Robotik',
          sehir: 'İstanbul',
          secili: EVENT,
        },
        '2026-12-21',
      ),
    ).toEqual({
      view: 'hafta',
      anchor: '2027-01-01',
      filters: {
        university_id: UNI,
        club: 'Robotik',
        category: 'career',
        format: 'online',
        city: 'İstanbul',
      },
      selected: EVENT,
    });
    expect(
      readCalendarParams(
        {
          gorunum: 'yil',
          tarih: '2026-02-31',
          universite: 'x',
          kategori: 'yok',
          kulup: 'a',
          secili: '1',
        },
        '2026-12-21',
      ),
    ).toEqual({ view: 'ay', anchor: '2026-12-21', filters: {} });
    expect(readAnchor('1999-01')).toBeUndefined();
    expect(readAnchor('2026-13')).toBeUndefined();
    expect(readAnchor('2026-02-28')).toBe('2026-02-28');
  });

  it('"Yalnız takiptekiler" (WEB-187): `takipte=1` okunur ve adreste korunur; başka değer yok sayılır', () => {
    expect(readCalendarParams({ takipte: '1' }, '2026-12-21').filters).toEqual({ tracked: '1' });
    expect(readCalendarParams({ takipte: 'evet' }, '2026-12-21').filters).toEqual({});
    expect(calendarQuery({ view: 'liste', filters: { tracked: '1' } })).toEqual({
      gorunum: 'liste',
      takipte: '1',
    });
  });

  it('ay penceresi: Pazartesi başlangıçlı 42 gün, gezinme ay ay', () => {
    // 1 Aralık 2026 Salı → ızgara 30 Kasım Pazartesi'den.
    const w = calendarWindow('ay', '2026-12-21', '2026-12-21');
    expect(w.from).toBe('2026-11-30');
    expect(w.to).toBe('2027-01-10');
    expect(w.days).toHaveLength(42);
    expect(w.period).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect([w.prev, w.next, w.current]).toEqual(['2026-11', '2027-01', '2026-12']);
    // Ocak geçişi ve Şubat (28 gün).
    expect(calendarWindow('ay', '2027-02-10', '2026-12-21').period).toEqual({
      start: '2027-02-01',
      end: '2027-02-28',
    });
  });

  it('hafta ve liste pencereleri', () => {
    const week = calendarWindow('hafta', '2026-12-24', '2026-12-21');
    expect(week.days).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
    expect([week.prev, week.next, week.current]).toEqual([
      '2026-12-14',
      '2026-12-28',
      '2026-12-21',
    ]);
    const list = calendarWindow('liste', '2026-12-05', '2026-12-21');
    expect([list.from, list.to, list.days.length]).toEqual(['2026-12-01', '2026-12-31', 31]);
    expect(viewDate('hafta', '2026-12-24')).toBe('2026-12-21');
    expect(viewDate('liste', '2026-12-24')).toBe('2026-12');
  });

  it('kart: yalnız herkese açık ve yayımlanmış/biten/iptal; gün Türkiye saatinde', () => {
    expect(toCalendarEvent(card({ visibility: 'members' }))).toBeNull();
    expect(toCalendarEvent(card({ visibility: 'university' }))).toBeNull();
    expect(toCalendarEvent(card({ status: 'draft' }))).toBeNull();
    const late = toCalendarEvent(card({ starts_at: '2026-12-15T22:30:00Z' }));
    expect(late?.day).toBe('2026-12-16');
    expect(toCalendarEvent(card())).toMatchObject({
      id: EVENT,
      host: { orgId: UNI, kind: 'club', name: 'Robotik Kulübü', slug: 'robotik' },
      targetable: true,
      status: 'published',
    });
  });

  it('günlere gruplama başlangıç sırasıyla; pencere dışı düşer', () => {
    const a = toCalendarEvent(card({ event_id: 'a', starts_at: '2026-12-15T12:00:00Z' }))!;
    const b = toCalendarEvent(card({ event_id: 'b', starts_at: '2026-12-15T08:00:00Z' }))!;
    const out = toCalendarEvent(card({ event_id: 'c', starts_at: '2027-03-01T08:00:00Z' }))!;
    const map = groupByDay([a, b, out], ['2026-12-15', '2026-12-16']);
    expect(map.get('2026-12-15')?.map((e) => e.id)).toEqual(['b', 'a']);
    expect(map.get('2026-12-16')).toEqual([]);
    expect([...map.keys()]).toEqual(['2026-12-15', '2026-12-16']);
  });

  it('sorgu: varsayılan görünüm yazılmaz, süzgeçler Türkçe parametrede', () => {
    expect(calendarQuery({ view: 'ay', filters: {}, date: '2026-12' })).toEqual({
      tarih: '2026-12',
    });
    expect(
      calendarQuery({ view: 'liste', filters: { university_id: UNI, category: 'career' } }),
    ).toEqual({ gorunum: 'liste', universite: UNI, kategori: 'career' });
    expect(calendarHref('/sirket/x/etkinlikler', {})).toBe('/sirket/x/etkinlikler');
    expect(calendarHref('/p', { gorunum: 'hafta', tarih: '2026-12-21' })).toBe(
      '/p?gorunum=hafta&tarih=2026-12-21',
    );
  });

  it('ızgara klavyesi: oklar gün/hafta, Home/End haftanın ucu', () => {
    expect(moveDay('2026-12-16', 'ArrowLeft')).toBe('2026-12-15');
    expect(moveDay('2026-12-16', 'ArrowRight')).toBe('2026-12-17');
    expect(moveDay('2026-12-16', 'ArrowUp')).toBe('2026-12-09');
    expect(moveDay('2026-12-16', 'ArrowDown')).toBe('2026-12-23');
    expect(moveDay('2026-12-16', 'Home')).toBe('2026-12-14');
    expect(moveDay('2026-12-16', 'End')).toBe('2026-12-20');
    expect(moveDay('2026-12-16', 'Tab')).toBeUndefined();
  });
});
