import { createFormatter } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { publicEvent } from '@/test/fixtures/public';

import {
  eventIcs,
  formatEventStart,
  formatEventWhen,
  icsHref,
  mapSearchUrl,
  registrationCta,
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
    expect(
      registrationCta(view({ capacity: 50, confirmed_count: 50, waitlist_enabled: false })),
    ).toEqual({ kind: 'none', note: { key: 'full' } });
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
