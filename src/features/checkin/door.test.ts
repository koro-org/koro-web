import { describe, expect, it } from 'vitest';

import { type DoorAccess, doorRole, doorState, type DoorView, doorView } from './door';

const ENDS = '2026-12-20T18:00:00Z';
const before = new Date('2026-12-20T17:00:00Z');
const after = new Date('2026-12-20T19:00:00Z');
const dayAfter = new Date('2026-12-21T18:00:00Z');
const FINALIZED = '2026-12-20T18:30:00Z';
const open = { checkin_enabled: true, status: 'published', ends_at: ENDS } as const;
const off = { ...open, checkin_enabled: false } as const;
const finalized = { ...open, status: 'completed', attendance_finalized_at: FINALIZED } as const;

describe('doorRole (WEB-184: getEvent.door_access)', () => {
  it('Go alanı esastır; kulüp yöneticisi de görevli olarak değil yönetici olarak sekmeleri görür', () => {
    expect(doorRole('club_admin', { door_access: 'manager' })).toEqual({
      access: 'manager',
      doorOnly: false,
    });
  });
  it('kulüpte yönetim rolü olmayan görevli: Go yetkisi, yalnız kapı sekmesi', () => {
    expect(doorRole('member', { door_access: 'scanner' })).toEqual({
      access: 'scanner',
      doorOnly: true,
    });
    expect(doorRole(undefined, { door_access: 'manager' })).toEqual({
      access: 'manager',
      doorOnly: true,
    });
  });
  it('alan yoksa kulüp yöneticisi yönetici, öteki kişi bilinmez (sekmeler kalır; karar Go)', () => {
    expect(doorRole('club_admin', {})).toEqual({ access: 'manager', doorOnly: false });
    expect(doorRole('member', {})).toEqual({ access: 'unknown', doorOnly: false });
    expect(doorRole(undefined, {})).toEqual({ access: 'unknown', doorOnly: false });
  });
});

describe('doorState', () => {
  it.each([
    [open, before, 'open'],
    [open, after, 'open'],
    [open, dayAfter, 'closed'],
    [off, before, 'off'],
    [off, dayAfter, 'off'],
    [{ ...open, status: 'draft' }, before, 'draft'],
    [{ ...open, status: 'cancelled' }, before, 'cancelled'],
    [{ ...open, status: 'completed' }, after, 'open'],
    [finalized, after, 'finalized'],
    [{ ...finalized, status: 'published' }, after, 'finalized'],
    [{ ...finalized, checkin_enabled: false }, dayAfter, 'finalized'],
    [{ ...finalized, status: 'cancelled' }, after, 'cancelled'],
  ] as const)('%o @ %s → %s', (event, now, state) => {
    expect(doorState(event, now)).toBe(state);
  });
});

/**
 * Rol × durum tablosu (WEB-184). "açık": etkinlik sürüyor; "bitmiş": bitti, yoklama açık; "kesinleşmiş":
 * `attendance_finalized_at` dolu. Okutma görevlisi bitmiş etkinlikte de yoklama ve geçersiz kılma görmez.
 */
const H = 'hidden';
const table: [DoorAccess, string, Date, typeof open | typeof finalized, DoorView][] = [
  ['scanner', 'açık', before, open, { state: 'open', desk: true, canVoid: false, finalize: H }],
  ['scanner', 'bitmiş', after, open, { state: 'open', desk: true, canVoid: false, finalize: H }],
  [
    'scanner',
    'kesinleşmiş',
    after,
    finalized,
    { state: 'finalized', desk: false, canVoid: false, finalize: H },
  ],
  [
    'manager',
    'açık',
    before,
    open,
    { state: 'open', desk: true, canVoid: true, finalize: 'later' },
  ],
  ['manager', 'bitmiş', after, open, { state: 'open', desk: true, canVoid: true, finalize: 'now' }],
  [
    'manager',
    'kesinleşmiş',
    after,
    finalized,
    { state: 'finalized', desk: false, canVoid: false, finalize: H },
  ],
  [
    'unknown',
    'açık',
    before,
    open,
    { state: 'open', desk: true, canVoid: true, finalize: 'later' },
  ],
  ['unknown', 'bitmiş', after, open, { state: 'open', desk: true, canVoid: true, finalize: 'now' }],
  [
    'unknown',
    'kesinleşmiş',
    after,
    finalized,
    { state: 'finalized', desk: false, canVoid: false, finalize: H },
  ],
];

describe('doorView: rol × durum (WEB-184)', () => {
  it.each(table)('%s, %s', (access, _label, now, event, view) => {
    expect(doorView(event, access, now)).toEqual(view);
  });

  it('okutma görevlisi kapalı kapıda: form yok, yönetim eylemi yok', () => {
    expect(doorView(off, 'scanner', before)).toEqual({
      state: 'off',
      desk: false,
      canVoid: false,
      finalize: 'hidden',
    });
  });
  it('yönetici kapalı kapıda: form ve yoklama yok, geçersiz kılma kalır', () => {
    expect(doorView(off, 'manager', after)).toEqual({
      state: 'off',
      desk: false,
      canVoid: true,
      finalize: 'hidden',
    });
  });
  it('yoklama kendiliğinden kapandı ama an henüz görünmüyor: geçersiz kılma da yok', () => {
    expect(doorView(open, 'manager', dayAfter)).toEqual({
      state: 'closed',
      desk: false,
      canVoid: false,
      finalize: 'hidden',
    });
  });
});
