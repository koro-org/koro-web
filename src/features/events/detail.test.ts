import { createFormatter } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { publicEvent } from '@/test/fixtures/public';

import {
  eventIcs,
  formatEventStart,
  formatEventWhen,
  formatMoment,
  hourSuffix,
  icsHref,
  mapSearchUrl,
  registrationCta,
  registrationGate,
} from './detail';
import { toEventView } from './view';

/** Taklit üreticisi kontenjan ve sayıyı rastgele verir; testler sabit tabanla başlar. */
const view = (over: Parameters<typeof publicEvent>[0] = {}) =>
  toEventView(
    publicEvent({ capacity: undefined, confirmed_count: 0, waitlist_enabled: false, ...over }),
  )!;
const TZ = 'Europe/Istanbul';
const format = createFormatter({ locale: 'tr', timeZone: TZ });

describe('registrationCta (AS §4.3 durum tablosu)', () => {
  it('kayıt açık: "Kayıt ol"; 10 ve üstü onaylı kayıtta "N kişi katılıyor", altında satır yok', () => {
    expect(registrationCta(view({ confirmed_count: 3 }))).toEqual({
      kind: 'register',
      waitlist: false,
    });
    expect(registrationCta(view({ confirmed_count: 48 }))).toEqual({
      kind: 'register',
      waitlist: false,
      note: { key: 'attending', count: 48 },
    });
  });

  it('"Son N yer" yazılmaz; doluysa bekleme listesi ya da "Kontenjan doldu"', () => {
    expect(registrationCta(view({ capacity: 50, confirmed_count: 47 }))).toEqual({
      kind: 'register',
      waitlist: false,
      note: { key: 'attending', count: 47 },
    });
    expect(
      registrationCta(view({ capacity: 50, confirmed_count: 50, waitlist_enabled: true })),
    ).toEqual({ kind: 'register', waitlist: true, note: { key: 'full' } });
    // Yeni kayıt yok ama okurun kendi kaydı gösterilir (WEB-175 K02): `closed`, `none` değil.
    expect(
      registrationCta(view({ capacity: 50, confirmed_count: 50, waitlist_enabled: false })),
    ).toEqual({ kind: 'closed', note: { key: 'full' } });
  });

  it('K04: elle onaylı dolu etkinlik bekleme listesine değil kulüp onayına gider', () => {
    for (const waitlist_enabled of [true, false]) {
      expect(
        registrationCta(
          view({ capacity: 2, confirmed_count: 2, waitlist_enabled, registration_mode: 'manual' }),
        ),
      ).toEqual({ kind: 'register', waitlist: false, note: { key: 'full' } });
    }
  });

  it('kayıt gerekmez: "Takvime ekle"; geçmiş ve iptalde düğme yok', () => {
    expect(registrationCta(view({ requires_registration: false }))).toEqual({
      kind: 'calendar',
      note: { key: 'notRequired' },
    });
    expect(registrationCta(view({ status: 'completed' }))).toEqual({
      kind: 'none',
      note: { key: 'ended' },
    });
    expect(registrationCta(view({ status: 'cancelled', cancel_reason: 'Hava' }))).toEqual({
      kind: 'none',
      note: { key: 'cancelled', reason: 'Hava' },
    });
  });
});

describe('registrationGate (WEB-175 K03: kayıt penceresi istek anında)', () => {
  const timing = {
    startsAt: '2027-05-08T15:00:00Z',
    endsAt: '2027-05-08T18:00:00Z',
    timeZone: TZ,
    registrationOpensAt: '2027-05-01T07:00:00Z',
    registrationClosesAt: '2027-05-07T11:00:00Z',
  };
  const at = (iso: string) => Date.parse(iso);

  it('açılıştan önce "açılıyor" (an ve saat dilimiyle); açılış anında açık', () => {
    expect(registrationGate(timing, { waitlist: false, now: at('2027-05-01T06:59:59Z') })).toEqual({
      open: false,
      note: {
        key: 'registrationNotOpen',
        at: '2027-05-01T07:00:00Z',
        timeZone: TZ,
        now: '2027-05-01T06:59:59.000Z',
      },
    });
    expect(registrationGate(timing, { waitlist: false, now: at('2027-05-01T07:00:00Z') })).toEqual({
      open: true,
      deadline: {
        key: 'registrationDeadline',
        at: '2027-05-07T11:00:00Z',
        timeZone: TZ,
        now: '2027-05-01T07:00:00.000Z',
      },
    });
  });

  it('kapanışın bir saniye öncesi açık, tam kapanış anı ve sonrası kapalı (Go ile aynı sınır)', () => {
    expect(
      registrationGate(timing, { waitlist: false, now: at('2027-05-07T10:59:59Z') }).open,
    ).toBe(true);
    for (const now of ['2027-05-07T11:00:00Z', '2027-05-07T11:00:01Z']) {
      expect(registrationGate(timing, { waitlist: false, now: at(now) })).toEqual({
        open: false,
        note: { key: 'registrationClosed' },
      });
    }
  });

  it('bitişten itibaren "sona erdi"; bekleme listesine başlangıçtan sonra girilmez', () => {
    const open = { ...timing, registrationOpensAt: undefined, registrationClosesAt: undefined };
    expect(registrationGate(open, { waitlist: false, now: at('2027-05-08T18:00:00Z') })).toEqual({
      open: false,
      note: { key: 'ended' },
    });
    expect(registrationGate(open, { waitlist: true, now: at('2027-05-08T15:00:00Z') })).toEqual({
      open: false,
      note: { key: 'full' },
    });
    expect(registrationGate(open, { waitlist: true, now: at('2027-05-08T14:59:59Z') })).toEqual({
      open: true,
    });
    expect(registrationGate(open, { waitlist: false, now: at('2027-05-08T16:00:00Z') })).toEqual({
      open: true,
    });
  });

  it('Türkçe saat eki ve "bugün/yarın" etkinliğin saat diliminde', () => {
    expect(
      [
        [10, 0],
        [18, 0],
        [14, 0],
        [21, 40],
        [9, 30],
        [0, 0],
        [13, 15],
        [12, 20],
        [11, 50],
        [16, 0],
      ].map(([h, m]) => hourSuffix(h!, m!)),
    ).toEqual(['da', 'de', 'te', 'ta', 'da', 'da', 'te', 'de', 'de', 'da']);
    const now = '2027-05-07T20:30:00Z'; // İstanbul'da 7 Mayıs 23:30
    expect(formatMoment(format, { at: '2027-05-07T20:45:00Z', timeZone: TZ, now })).toEqual({
      day: 'today',
      date: 'Cum 7 May',
      time: '23:45',
      suffix: 'te',
    });
    expect(formatMoment(format, { at: '2027-05-07T21:00:00Z', timeZone: TZ, now })).toMatchObject({
      day: 'tomorrow',
      time: '00:00',
      suffix: 'da',
    });
    expect(formatMoment(format, { at: '2027-05-09T11:00:00Z', timeZone: TZ, now })).toMatchObject({
      day: 'date',
      date: 'Paz 9 May',
      time: '14:00',
      suffix: 'te',
    });
  });
});

describe('tek tarih satırı (07 §6.1/8)', () => {
  it('aynı gün: "Çar 10 Mar · 18:00–21:00", etkinliğin saat diliminde', () => {
    expect(
      formatEventWhen(format, {
        startsAt: '2027-03-10T15:00:00Z',
        endsAt: '2027-03-10T18:00:00Z',
        timeZone: TZ,
      }),
    ).toBe('Çar 10 Mar · 18:00–21:00');
  });

  it('ertesi güne taşan, bitişsiz ve tüm gün', () => {
    expect(
      formatEventWhen(format, {
        startsAt: '2027-03-10T19:00:00Z',
        endsAt: '2027-03-10T23:30:00Z',
        timeZone: TZ,
      }),
    ).toBe('Çar 10 Mar · 22:00 – Per 11 Mar · 02:30');
    expect(formatEventWhen(format, { startsAt: '2027-03-10T15:00:00Z', timeZone: TZ })).toBe(
      'Çar 10 Mar · 18:00',
    );
    expect(
      formatEventWhen(format, {
        startsAt: '2027-03-10T00:00:00Z',
        endsAt: '2027-03-11T00:00:00Z',
        timeZone: TZ,
        allDay: true,
      }),
    ).toBe('Çar 10 Mar – Per 11 Mar');
    expect(
      formatEventStart(format, { startsAt: '2027-03-10T15:00:00Z', timeZone: TZ, allDay: true }),
    ).toBe('Çar 10 Mar');
  });
});

describe('takvim dosyası ve harita', () => {
  it('iCalendar: UTC zamanlar, kaçırılmış metin, CRLF, 75 sekizlikte katlama', () => {
    const ics = eventIcs({
      uid: 'e1',
      title: 'Go; atölye, giriş\nücretsiz',
      startsAt: '2027-03-10T15:00:00Z',
      endsAt: '2027-03-10T18:00:00Z',
      location: 'Kültür Merkezi, Ankara',
      url: 'https://koro.example/etkinlikler/e1-go',
    });
    expect(ics).toContain('DTSTART:20270310T150000Z\r\n');
    expect(ics).toContain('DTEND:20270310T180000Z\r\n');
    expect(ics).toContain('SUMMARY:Go\\; atölye\\, giriş\\nücretsiz\r\n');
    expect(ics).toContain('LOCATION:Kültür Merkezi\\, Ankara\r\n');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    const long = eventIcs({ uid: 'e2', title: 'ş'.repeat(80), startsAt: '2027-03-10T15:00:00Z' });
    for (const line of long.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(icsHref('A B')).toBe('data:text/calendar;charset=utf-8,A%20B');
  });

  it('harita araması yalnız mekân metnini taşır', () => {
    expect(mapSearchUrl('Kültür Merkezi, Ankara')).toBe(
      'https://www.google.com/maps/search/K%C3%BClt%C3%BCr%20Merkezi%2C%20Ankara',
    );
  });
});
