import { describe, expect, it } from 'vitest';

import { doorRole, doorState, doorView } from './door';

const ENDS = '2026-12-20T18:00:00Z';
const before = new Date('2026-12-20T17:00:00Z');
const after = new Date('2026-12-20T19:00:00Z');
const dayAfter = new Date('2026-12-21T18:00:00Z');
const open = { checkin_enabled: true, status: 'published', ends_at: ENDS } as const;
const off = { ...open, checkin_enabled: false } as const;

describe('doorRole (WEB-176)', () => {
  it('kulüp yöneticisi her zaman yönetici, görevli satırına bakılmaz', () => {
    expect(doorRole('club_admin', { door_access: 'scanner', staff_role: 'scanner' })).toEqual({
      access: 'manager',
      doorOnly: false,
    });
  });
  it('görevli satırı Go `door_access`ını verir; görev rolü varsa yalnız kapı', () => {
    expect(doorRole('member', { door_access: 'scanner', staff_role: 'scanner' })).toEqual({
      access: 'scanner',
      doorOnly: true,
    });
    expect(doorRole(undefined, { door_access: 'manager', staff_role: 'manager' })).toEqual({
      access: 'manager',
      doorOnly: true,
    });
    expect(doorRole(undefined, { door_access: 'manager' })).toEqual({
      access: 'manager',
      doorOnly: false,
    });
  });
  it('satır yoksa bilinmez: yönetim sekmeleri kalır (karar Go)', () => {
    expect(doorRole('member', undefined)).toEqual({ access: 'unknown', doorOnly: false });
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
  ] as const)('%o @ %s → %s', (event, now, state) => {
    expect(doorState(event, now)).toBe(state);
  });
});

describe('doorView: iki rol × açık/kapalı (K10)', () => {
  it('okutma görevlisi açık kapıda: form var, geçersiz kılma ve yoklama yok', () => {
    expect(doorView(open, 'scanner', after)).toEqual({
      state: 'open',
      desk: true,
      canVoid: false,
      finalize: 'hidden',
    });
  });
  it('okutma görevlisi kapalı kapıda: form yok, yönetim eylemi yok', () => {
    expect(doorView(off, 'scanner', before)).toEqual({
      state: 'off',
      desk: false,
      canVoid: false,
      finalize: 'hidden',
    });
  });
  it('yönetici açık kapıda: yoklama yalnız bitişten sonra', () => {
    expect(doorView(open, 'manager', before)).toEqual({
      state: 'open',
      desk: true,
      canVoid: true,
      finalize: 'later',
    });
    expect(doorView(open, 'manager', after).finalize).toBe('now');
  });
  it('yönetici kapalı kapıda: form ve yoklama yok, geçersiz kılma kalır', () => {
    expect(doorView(off, 'manager', after)).toEqual({
      state: 'off',
      desk: false,
      canVoid: true,
      finalize: 'hidden',
    });
  });
  it('yoklama kendiliğinden kapandıktan sonra geçersiz kılma da yok', () => {
    expect(doorView(open, 'manager', dayAfter)).toEqual({
      state: 'closed',
      desk: false,
      canVoid: false,
      finalize: 'hidden',
    });
  });
  it('bilinmeyen yetki yönetici gibi gösterilir (karar Go)', () => {
    expect(doorView(open, 'unknown', after)).toEqual(doorView(open, 'manager', after));
  });
});
