import { describe, expect, it } from 'vitest';

import { linkPathCatalog } from '@/lib/api/generated/link-paths';

import {
  appLinkHref,
  appLinkRedirect,
  compilePattern,
  LEGACY_CLUB_PATTERN,
  matchAppLink,
  webRouteOf,
} from './app-links';
import { isProtectedPath, ORG_PANEL_PATHS, type PanelKind } from './routes';

const ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
const ID2 = '0192f0a4-1111-7000-8000-000000000001';
const ID3 = '0192f0a4-1111-7000-8000-000000000002';

/** Katalog biçiminin örnek yolu: her parametreye Go kuralına uyan bir değer. */
function sample(pattern: string): string {
  return pattern
    .replace('{club_slug}', 'odtu-robotik')
    .replace('{order_no}', 'KR0123ABCD')
    .replace(/\{[a-z_]+_id\}/, ID)
    .replace(/\{[a-z_]+_id\}/, ID2)
    .replace(/\{[a-z_]+_id\}/, ID3);
}

describe('bildirim bağlantı kataloğu (x-koro-link-paths)', () => {
  it('sözleşmeden üretildi; her biçimin parametreleri tanınır', () => {
    expect(linkPathCatalog.length).toBeGreaterThan(0);
    for (const { pattern } of linkPathCatalog) {
      expect(compilePattern(pattern), pattern).not.toBeNull();
    }
  });

  it('her biçimin örnek yolu kendi biçimine eşlenir', () => {
    for (const { pattern } of linkPathCatalog) {
      expect(matchAppLink(sample(pattern))?.pattern, pattern).toBe(pattern);
    }
  });

  it('bağlamsız (proxy) web rotası yalnız alıcının kendi ekranlarında (org türü bilinmez)', () => {
    const routed = linkPathCatalog
      .filter(({ pattern }) => appLinkHref(sample(pattern)))
      .map(({ pattern, audience }) => ({ pattern, audience }));
    expect(routed.every(({ audience }) => audience === 'user')).toBe(true);
    expect(routed.map((r) => r.pattern)).toEqual([
      '/me/access-grants',
      '/me/club-claims',
      '/me/contact-requests/{contact_request_id}',
      '/me/registrations/{registration_id}',
      '/me/security-events',
      '/me/terms',
      '/me/student-verification',
      '/posts/{post_id}',
      '/clubs/by-slug/{club_slug}',
    ]);
  });

  it('her güncel org biçimi en az bir panel türünde web sayfasına gider; eski kayıt biçimi gitmez', () => {
    const kinds = Object.keys(ORG_PANEL_PATHS) as PanelKind[];
    const routedFor = (pattern: string) =>
      kinds.filter((kind) => appLinkHref(sample(pattern), { orgKind: () => kind }));
    for (const { pattern, audience, legacy } of linkPathCatalog) {
      if (audience !== 'org') continue;
      if (legacy) expect(routedFor(pattern), pattern).toEqual([]);
      else expect(routedFor(pattern).length, pattern).toBeGreaterThan(0);
    }
    expect(appLinkHref(`/orgs/${ID}/sales`, { orgKind: () => 'club' })).toBe(
      `/kulup/${ID}/satislar`,
    );
    expect(appLinkHref(`/orgs/${ID}/sales`, { orgKind: () => undefined })).toBeUndefined();
  });

  it('iade talebi bağlantıları (WEB-024): alıcı şirketin ve satıcı kulübün panelinde', () => {
    const company = { orgKind: () => 'company' as const };
    const club = { orgKind: () => 'club' as const };
    expect(appLinkHref(`/orgs/${ID}/refund-requests/${ID2}`, company)).toBe(
      `/sirket/${ID}/iade-talepleri/${ID2}`,
    );
    expect(appLinkHref(`/orgs/${ID}/refund-requests/${ID2}`, club)).toBeUndefined();
    expect(appLinkHref(`/orgs/${ID}/sales/refund-requests/${ID2}`, club)).toBe(
      `/kulup/${ID}/satislar/iade-talepleri/${ID2}`,
    );
    expect(
      appLinkHref(`/orgs/${ID}/sales/refund-requests/${ID2}`, { orgKind: () => 'university' }),
    ).toBeUndefined();
    // Yönetim bağlantıları henüz eşlenmez (bağlamsız proxy yönlendirmesi yalnız kişinin kendi ekranları için).
    expect(appLinkHref(`/admin/refund-requests/${ID}`)).toBeUndefined();
  });

  it.each([
    ['/me/access-grants', '/ayarlar/erisim-izinleri'],
    ['/me/club-claims', '/uyeliklerim/kulup-talepleri'],
    [`/me/contact-requests/${ID}`, `/mesajlar/${ID}`],
    [`/me/registrations/${ID}`, `/etkinliklerim/kayit/${ID}`],
    ['/me/security-events', '/ayarlar/guvenlik'],
    ['/me/terms', '/ayarlar/kullanim-kosullari'],
    [`/posts/${ID}`, '/duyurular'],
    ['/clubs/by-slug/odtu-robotik', '/kulupler/odtu-robotik'],
  ])('%s → %s', (path, href) => expect(appLinkHref(path)).toBe(href));

  it('eski kulüp biçimi eşleşir ama eşzamanlı rotası yok (getClub gerekir)', () => {
    const match = matchAppLink(`/clubs/${ID}`)!;
    expect(match).toMatchObject({ pattern: LEGACY_CLUB_PATTERN, legacy: true });
    expect(match.params).toEqual({ club_org_id: ID });
    expect(webRouteOf(match)).toBeUndefined();
  });

  it('sorgulu yönetim biçimi parametresiyle eşleşir', () => {
    expect(matchAppLink('/admin/orders?order_no=KR0123ABCD')?.params).toEqual({
      order_no: 'KR0123ABCD',
    });
    expect(matchAppLink('/admin/orders?order_no=KR0123ABCDx')).toBeUndefined();
  });

  it.each([
    '/me/registrations/ABC',
    `/me/registrations/${ID}/x`,
    `/me/registrations/${ID.toUpperCase()}`,
    '/clubs/by-slug/Kulup',
    '/clubs/by-slug/a--b',
    '/clubs/by-slug/../../x',
    `//evil.example/me/registrations/${ID}`,
    `/me/registrations/${ID}?x=1`,
    '/me/access-grantsX',
    `/${'a'.repeat(600)}`,
  ])('biçim dışı yol eşleşmez: %s', (path) => {
    expect(matchAppLink(path)).toBeUndefined();
  });
});

describe('e-posta uygulama yolu yönlendirmesi (T-377)', () => {
  it.each([
    [`/me/registrations/${ID}`, `/etkinliklerim/kayit/${ID}`],
    [`/me/contact-requests/${ID}`, `/mesajlar/${ID}`],
    [`/posts/${ID}`, '/duyurular'],
    ['/me/student-verification', '/profil/ogrenci-dogrulama'],
    ['/me/terms', '/ayarlar/kullanim-kosullari'],
  ])('%s → %s', (path, href) => expect(appLinkRedirect(path)).toBe(href));

  it.each([
    `/orgs/${ID}/contact-requests/${ID2}`,
    '/admin/platform-roles',
    '/admin/review-queue',
    `/clubs/${ID}`,
    '/kulupler/odtu-robotik',
    '/panel',
  ])('web karşılığı olmayan ya da zaten web yolu: yönlendirme yok (%s)', (path) => {
    expect(appLinkRedirect(path)).toBeUndefined();
  });

  it('hiçbir katalog kaynağı web rotası değildir (döngü yok); hedefler Türkçe rotalar', () => {
    for (const { pattern } of linkPathCatalog) {
      const href = appLinkHref(sample(pattern));
      if (!href) continue;
      expect(appLinkRedirect(href)).toBeUndefined();
      expect(href.startsWith('/') && !href.startsWith('//')).toBe(true);
    }
    expect(isProtectedPath('/me/registrations')).toBe(false);
  });
});
