import { describe, expect, it, vi } from 'vitest';

import { notificationHref } from './link';

const CLUB = '0192f0a4-1111-7000-8000-000000000001';
const R = '0192f0a4-1111-7000-8000-000000000002';

describe('notificationHref', () => {
  it('katalog biçimi tek tablodan Türkçe rotaya', async () => {
    const lookup = vi.fn();
    expect(await notificationHref(`/me/registrations/${R}`, lookup)).toBe(
      `/etkinliklerim/kayit/${R}`,
    );
    expect(await notificationHref('/clubs/by-slug/odtu-robotik', lookup)).toBe(
      '/kulupler/odtu-robotik',
    );
    expect(lookup).not.toHaveBeenCalled();
  });

  it('eski /clubs/{club_org_id}: slug getClub ile bulunur', async () => {
    const lookup = vi.fn(async () => 'odtu-robotik');
    expect(await notificationHref(`/clubs/${CLUB}`, lookup)).toBe('/kulupler/odtu-robotik');
    expect(lookup).toHaveBeenCalledWith(CLUB);
  });

  it('eski biçimde kulüp bulunamazsa ya da okuma hata verirse bağlantı yok', async () => {
    expect(await notificationHref(`/clubs/${CLUB}`, async () => undefined)).toBeUndefined();
    expect(
      await notificationHref(`/clubs/${CLUB}`, () => Promise.reject(new Error('ağ'))),
    ).toBeUndefined();
  });

  it.each([
    undefined,
    '',
    `/events/${CLUB}/registrations/${R}`, // organizasyon paneli: web'de yok
    '/admin/review-queue',
    `/orders/${R}`,
    '/clubs/ODTU',
    '//evil.example',
    `/me/registrations/${R}/../../x`,
  ])('web karşılığı olmayan ya da biçim dışı yol bağlantı olmaz: %s', async (path) => {
    const lookup = vi.fn();
    expect(await notificationHref(path, lookup)).toBeUndefined();
    expect(lookup).not.toHaveBeenCalled();
  });
});
