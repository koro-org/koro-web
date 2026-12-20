import { describe, expect, it } from 'vitest';

import { publicEvent } from '@/test/fixtures/public';

import { cancelWindow, onlineUrlOf, viewerFromEvent } from './viewer-state';

const NOW = Date.parse('2027-03-01T09:00:00Z');
const TZ = 'Europe/Istanbul';
/** Kayıt penceresi açık, kontenjansız, otomatik onaylı taban; testler yalnız değişeni yazar. */
const event = (over: Parameters<typeof publicEvent>[0] = {}) =>
  publicEvent({
    my_registration: undefined,
    capacity: undefined,
    confirmed_count: 0,
    waitlist_enabled: false,
    registration_mode: 'auto',
    registration_opens_at: undefined,
    registration_closes_at: undefined,
    cancel_deadline_at: undefined,
    online_url: undefined,
    ...over,
  });

describe('viewerFromEvent (WEB-175)', () => {
  it('K02: son yer dolduğunda kaydı olan okur kendi kaydını görür, olmayan "Kontenjan doldu"', () => {
    const full = { capacity: 2, confirmed_count: 2 };
    expect(
      viewerFromEvent(
        event({ ...full, my_registration: { registration_id: 'r1', status: 'confirmed' } }),
        NOW,
      ),
    ).toEqual({
      signedIn: true,
      registration: { registration_id: 'r1', status: 'confirmed' },
      cancel: { open: true },
    });
    expect(viewerFromEvent(event(full), NOW)).toEqual({
      signedIn: true,
      closed: { key: 'full' },
    });
  });

  it('K02: iptal ve bitiş kaydı olan okurda da kayıttan önce gelmez, kaydın kendisi gösterilir', () => {
    const viewer = viewerFromEvent(
      event({
        status: 'completed',
        my_registration: { registration_id: 'r1', status: 'checked_in' },
      }),
      NOW,
    );
    expect(viewer).toEqual({
      signedIn: true,
      registration: { registration_id: 'r1', status: 'checked_in' },
    });
  });

  it('K03: açılıştan önce açılış anı, açıkken "Son kayıt" satırı, kapanışta gerekçe', () => {
    expect(viewerFromEvent(event({ registration_opens_at: '2027-03-02T07:00:00Z' }), NOW)).toEqual({
      signedIn: true,
      closed: {
        key: 'registrationNotOpen',
        at: '2027-03-02T07:00:00Z',
        timeZone: TZ,
        now: new Date(NOW).toISOString(),
      },
    });
    expect(viewerFromEvent(event({ registration_closes_at: '2027-03-01T15:00:00Z' }), NOW)).toEqual(
      {
        signedIn: true,
        form: {
          waitlist: false,
          approval: false,
          full: false,
          deadline: {
            key: 'registrationDeadline',
            at: '2027-03-01T15:00:00Z',
            timeZone: TZ,
            now: new Date(NOW).toISOString(),
          },
        },
      },
    );
    expect(viewerFromEvent(event({ registration_closes_at: '2027-03-01T09:00:00Z' }), NOW)).toEqual(
      {
        signedIn: true,
        closed: { key: 'registrationClosed' },
      },
    );
  });

  it('K04: elle onaylı dolu etkinlikte form kulüp onayına gider (bekleme listesi değil)', () => {
    expect(
      viewerFromEvent(
        event({
          capacity: 1,
          confirmed_count: 1,
          waitlist_enabled: true,
          registration_mode: 'manual',
        }),
        NOW,
      ),
    ).toEqual({ signedIn: true, form: { waitlist: false, approval: true, full: true } });
  });

  it('K04: otomatik onaylı dolu etkinlikte bekleme listesi başlangıçtan sonra önerilmez', () => {
    const full = { capacity: 1, confirmed_count: 1, waitlist_enabled: true };
    expect(viewerFromEvent(event(full), NOW)).toEqual({
      signedIn: true,
      form: { waitlist: true, approval: false, full: true },
    });
    expect(viewerFromEvent(event(full), Date.parse('2027-03-10T15:00:00Z'))).toEqual({
      signedIn: true,
      closed: { key: 'full' },
    });
  });
});

describe('cancelWindow (K06: onaylı kaydın iptal süresi)', () => {
  const base = { startsAt: '2027-03-10T15:00:00Z', timeZone: TZ };

  it('son iptal anı yoksa başlangıca kadar; satır yok', () => {
    expect(cancelWindow(base, NOW)).toEqual({ open: true });
    expect(cancelWindow(base, Date.parse(base.startsAt))).toEqual({ open: false });
  });

  it('başlangıçtan önceki son iptal anı gösterilir ve o anda kapanır', () => {
    const deadline = { ...base, cancelDeadlineAt: '2027-03-09T15:00:00Z' };
    expect(cancelWindow(deadline, NOW)).toEqual({
      open: true,
      until: { at: '2027-03-09T15:00:00Z', timeZone: TZ, now: new Date(NOW).toISOString() },
    });
    expect(cancelWindow(deadline, Date.parse('2027-03-09T15:00:00Z')).open).toBe(false);
  });

  it('başlangıçtan sonraki son iptal anı başlangıçla sınırlanır', () => {
    expect(cancelWindow({ ...base, cancelDeadlineAt: '2027-03-11T00:00:00Z' }, NOW)).toEqual({
      open: true,
    });
  });
});

describe('onlineUrlOf (K01)', () => {
  it('yalnız çevrim içi/hibrit etkinlikte ve Go adresi verdiyse', () => {
    expect(onlineUrlOf({ format: 'online', online_url: 'https://meet.example/a' })).toBe(
      'https://meet.example/a',
    );
    expect(onlineUrlOf({ format: 'hybrid', online_url: undefined })).toBeUndefined();
    expect(
      onlineUrlOf({ format: 'in_person', online_url: 'https://meet.example/a' }),
    ).toBeUndefined();
  });
});
