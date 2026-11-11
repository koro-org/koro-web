import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PLATFORM_ROLES } from '@/features/admin/roles';

import { linkPathCatalog } from '@/lib/api/generated/link-paths';

import {
  appLinkHref,
  appLinkRedirect,
  compilePattern,
  LEGACY_CLUB_PATTERN,
  matchAppLink,
  needsOrgKind,
  ROLES_UNKNOWN,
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
      '/me/conversations/{conversation_id}',
      '/me/registrations/{registration_id}',
      '/me/security-events',
      '/me/security',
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

  it.each([
    [`/orgs/${ID}/sales`, `/satislar`],
    [`/orgs/${ID}/payouts/${ID2}`, `/odemeler/hakedisler/${ID2}`],
    [`/orgs/${ID}/offerings`, `/teklifler`],
    [`/orgs/${ID}/payees/${ID2}`, `/odemeler/alacaklilar/${ID2}`],
    [`/orgs/${ID}/sales/refund-requests/${ID2}`, `/satislar/iade-talepleri/${ID2}`],
  ])(
    'satıcı bildirimi %s kulüp ve üniversite panelinde aynı sayfaya gider (WEB-029)',
    (path, page) => {
      expect(appLinkHref(path, { orgKind: () => 'club' })).toBe(`/kulup/${ID}${page}`);
      expect(appLinkHref(path, { orgKind: () => 'university' })).toBe(`/universite/${ID}${page}`);
      expect(appLinkHref(path, { orgKind: () => 'company' })).toBeUndefined();
    },
  );

  it('kuruluşlu sipariş/fatura/ana sayfa biçimleri panele gider (BE-144, WEB-039)', () => {
    const company = { orgKind: () => 'company' as const };
    const club = { orgKind: () => 'club' as const };
    const university = { orgKind: () => 'university' as const };
    // Alıcı sipariş + ödeme talimatı (`orders.line_dropped_direct` dahil): yalnız şirket paneli.
    expect(appLinkHref(`/orgs/${ID}/orders/${ID2}`, company)).toBe(
      `/sirket/${ID}/siparisler/${ID2}`,
    );
    expect(appLinkHref(`/orgs/${ID}/orders/${ID2}/payment-instructions`, company)).toBe(
      `/sirket/${ID}/siparisler/${ID2}/odeme`,
    );
    expect(appLinkHref(`/orgs/${ID}/orders/${ID2}`, club)).toBeUndefined();
    expect(appLinkHref(`/orgs/${ID}/orders/${ID2}/payment-instructions`, club)).toBeUndefined();
    // Fatura: org türünün paneli.
    expect(appLinkHref(`/orgs/${ID}/invoices/${ID2}`, company)).toBe(
      `/sirket/${ID}/faturalar/${ID2}`,
    );
    expect(appLinkHref(`/orgs/${ID}/invoices/${ID2}`, club)).toBe(`/kulup/${ID}/faturalar/${ID2}`);
    expect(appLinkHref(`/orgs/${ID}/invoices/${ID2}`, university)).toBe(
      `/universite/${ID}/faturalar/${ID2}`,
    );
    // Kuruluş doğrulandı: panel ana sayfası.
    expect(appLinkHref(`/orgs/${ID}`, company)).toBe(`/sirket/${ID}`);
    expect(appLinkHref(`/orgs/${ID}`, club)).toBe(`/kulup/${ID}`);
    expect(appLinkHref(`/orgs/${ID}`, university)).toBe(`/universite/${ID}`);
    // Üye olunmayan org: bağlantı yok.
    for (const path of [
      `/orgs/${ID}`,
      `/orgs/${ID}/orders/${ID2}`,
      `/orgs/${ID}/invoices/${ID2}`,
    ]) {
      expect(appLinkHref(path, { orgKind: () => undefined }), path).toBeUndefined();
      expect(appLinkHref(path), path).toBeUndefined();
    }
  });

  it('reddedilen kanıt bildirimleri (BE-154, WEB-041): satıcı panelinin hakediş/satış sayfası; finans ekranı', () => {
    // ledger.payout_receipt_rejected → /orgs/{org}/payouts/{id} + /admin/payouts/{id};
    // orders.delivery_evidence_rejected → /orgs/{org}/sales + /admin/orders?order_no=.
    for (const kind of ['club', 'university'] as const) {
      const ctx = { orgKind: () => kind };
      const root = ORG_PANEL_PATHS[kind];
      expect(appLinkHref(`/orgs/${ID}/payouts/${ID2}`, ctx)).toBe(
        `${root}/${ID}/odemeler/hakedisler/${ID2}`,
      );
      expect(appLinkHref(`/orgs/${ID}/sales`, ctx)).toBe(`${root}/${ID}/satislar`);
    }
    const fin = { platformRoles: ['finance_admin'] };
    expect(appLinkHref(`/admin/payouts/${ID}`, fin)).toBe(`/admin/finans/hakedisler/${ID}`);
    expect(appLinkHref('/admin/orders?order_no=KR0123ABCD', fin)).toBe('/admin/finans/siparisler');
  });

  it('reddedilen mali kanıt bildirimleri (BE-154b, WEB-042): bağlantılılar mevcut biçimlerle eşlenir', () => {
    // payments.refund_receipt_rejected → /admin/refunds/{id}; payments.refund_request_evidence_rejected →
    // /orgs/{org}/refund-requests/{id} + /admin/refund-requests/{id}; parties.bank_account_evidence_rejected →
    // /orgs/{org}/payees/{id} + /admin/bank-accounts; billing.invoice_pdf_rejected → /orgs/{org}/invoices/{id} +
    // /admin/invoices/{id}. Havale, doğrudan ödeme ve belge bildirimleri BE-159'dan beri bağlantılı (aşağıda).
    const fin = { platformRoles: ['finance_admin'] };
    expect(appLinkHref(`/admin/refunds/${ID}`, fin)).toBe('/admin/finans/iadeler');
    expect(appLinkHref(`/admin/refund-requests/${ID}`, fin)).toBe(
      `/admin/finans/iade-talepleri/${ID}`,
    );
    expect(appLinkHref('/admin/bank-accounts', fin)).toBe('/admin/finans/banka-hesaplari');
    expect(appLinkHref(`/admin/invoices/${ID}`, fin)).toBe('/admin/finans/faturalar');
    const company = { orgKind: () => 'company' as const };
    const root = ORG_PANEL_PATHS.company;
    expect(appLinkHref(`/orgs/${ID}/refund-requests/${ID2}`, company)).toBe(
      `${root}/${ID}/iade-talepleri/${ID2}`,
    );
    expect(appLinkHref(`/orgs/${ID}/invoices/${ID2}`, company)).toBe(
      `${root}/${ID}/faturalar/${ID2}`,
    );
    const club = { orgKind: () => 'club' as const };
    expect(appLinkHref(`/orgs/${ID}/payees/${ID2}`, club)).toBe(
      `${ORG_PANEL_PATHS.club}/${ID}/odemeler/alacaklilar/${ID2}`,
    );
  });

  it('reddedilen havale/ödeme/belge kanıtı (BE-159, WEB-044): finans ayrıntı ekranları; taraf belgesi org panelinde', () => {
    // payments.notify_rejected_evidence: havale ve havale iadesi dekontu → /admin/incoming-transfers/{id},
    // doğrudan ödeme → /admin/payments/{id}; parties belge → /admin/legal-parties/{id} + /orgs/{org}/legal-parties/{id}.
    const fin = { platformRoles: ['finance_admin'] };
    expect(appLinkHref(`/admin/incoming-transfers/${ID}`, fin)).toBe(
      `/admin/finans/gelen-havaleler/${ID}`,
    );
    expect(appLinkHref(`/admin/payments/${ID}`, fin)).toBe(`/admin/finans/odemeler/${ID}`);
    expect(appLinkHref(`/admin/legal-parties/${ID}`, fin)).toBe(
      `/admin/finans/yasal-taraflar/${ID}`,
    );
    // Sorgulu liste biçimiyle karışmaz.
    expect(appLinkHref('/admin/incoming-transfers?status=unmatched', fin)).toBe(
      '/admin/finans/gelen-havaleler?durum=unmatched',
    );
    for (const path of [
      `/admin/incoming-transfers/${ID}`,
      `/admin/payments/${ID}`,
      `/admin/legal-parties/${ID}`,
    ]) {
      // Yetkisiz rol ya da rolsüz okur: bağlantı yok; proxy (rol bilinmez) yönetim ekranına yönlendirir.
      expect(appLinkHref(path, { platformRoles: ['support'] }), path).toBeUndefined();
      expect(appLinkHref(path), path).toBeUndefined();
      expect(appLinkRedirect(path), path).toMatch(/^\/admin\/finans\//);
    }
    for (const kind of ['company', 'club', 'university'] as const) {
      expect(appLinkHref(`/orgs/${ID}/legal-parties/${ID2}`, { orgKind: () => kind })).toBe(
        `${ORG_PANEL_PATHS[kind]}/${ID}/yasal/${ID2}`,
      );
    }
    expect(appLinkHref(`/orgs/${ID}/legal-parties/${ID2}`, { orgKind: () => undefined })).toBe(
      undefined,
    );
  });

  it('yenilenen teslim kanıtı bildirimi (BE-158 orders.delivery_evidence_replaced): alıcı sipariş + finans ekranı', () => {
    // Alıcı şirket yöneticileri → /orgs/{org}/orders/{id}; itirazlı kalemde finans → /admin/orders?order_no=.
    expect(appLinkHref(`/orgs/${ID}/orders/${ID2}`, { orgKind: () => 'company' })).toBe(
      `/sirket/${ID}/siparisler/${ID2}`,
    );
    expect(
      appLinkHref('/admin/orders?order_no=KR0123ABCD', { platformRoles: ['finance_admin'] }),
    ).toBe('/admin/finans/siparisler');
  });

  it.each([`/orders/${ID}`, `/orders/${ID}/payment-instructions`, `/invoices/${ID}`])(
    'eski sipariş/fatura biçimi %s eşleşir (legacy) ama org taşımadığından bağlantı olmaz',
    (path) => {
      expect(matchAppLink(path)).toMatchObject({ legacy: true, audience: 'user' });
      expect(appLinkHref(path, { orgKind: () => 'company' })).toBeUndefined();
    },
  );

  it('org sayfa hedeflerinin sayfa dosyası var (her panel türünde)', () => {
    const kinds = Object.keys(ORG_PANEL_PATHS) as PanelKind[];
    for (const { pattern, audience, legacy } of linkPathCatalog) {
      if (audience !== 'org' || legacy) continue;
      for (const kind of kinds) {
        const href = appLinkHref(sample(pattern), { orgKind: () => kind });
        if (href) expect(hasPage(href), `${pattern} → ${href}`).toBe(true);
      }
    }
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
    ).toBe(`/universite/${ID}/satislar/iade-talepleri/${ID2}`);
    expect(
      appLinkHref(`/orgs/${ID}/sales/refund-requests/${ID2}`, { orgKind: () => 'company' }),
    ).toBeUndefined();
    // Rol bağlamı yoksa yönetim bağlantısı yok (güvenli varsayılan; WEB-032).
    expect(appLinkHref(`/admin/refund-requests/${ID}`)).toBeUndefined();
  });

  it.each([
    ['/me/access-grants', '/ayarlar/erisim-izinleri'],
    ['/me/club-claims', '/uyeliklerim/kulup-talepleri'],
    [`/me/contact-requests/${ID}`, `/mesajlar/${ID}`],
    [`/me/conversations/${ID}`, `/mesajlar/konusmalar/${ID}`],
    [`/me/registrations/${ID}`, `/etkinliklerim/kayit/${ID}`],
    ['/me/security-events', '/ayarlar/guvenlik'],
    ['/me/security', '/ayarlar/guvenlik'],
    ['/me/terms', '/ayarlar/kullanim-kosullari'],
    [`/posts/${ID}`, `/gonderiler/${ID}`],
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
    [`/me/conversations/${ID}`, `/mesajlar/konusmalar/${ID}`],
    [`/posts/${ID}`, `/gonderiler/${ID}`],
    ['/me/student-verification', '/profil/ogrenci-dogrulama'],
    ['/me/terms', '/ayarlar/kullanim-kosullari'],
  ])('%s → %s', (path, href) => expect(appLinkRedirect(path)).toBe(href));

  it.each([
    [`/admin/refund-requests/${ID}`, '', `/admin/finans/iade-talepleri/${ID}`],
    ['/admin/platform-roles', '', '/admin/platform-rolleri'],
    ['/admin/review-queue', '?utm=x', '/admin/moderasyon/inceleme'],
    [
      '/admin/incoming-transfers',
      '?status=unmatched',
      '/admin/finans/gelen-havaleler?durum=unmatched',
    ],
    ['/admin/orders', '?order_no=KR0123ABCD', '/admin/finans/siparisler'],
    ['/admin/orgs', '?status=pending_review', '/admin/kuruluslar?durum=pending_review'],
    ['/admin/orgs', '?tax_id_review=true', '/admin/kuruluslar?vergi-incelemesi=1'],
    [`/admin/invoices/${ID}`, '', '/admin/finans/faturalar'],
  ])('yönetim yolu rol bilinmeden yönetim ekranına (yetki Go’da): %s%s', (path, search, href) =>
    expect(appLinkRedirect(path, search)).toBe(href),
  );

  it.each([
    ['/admin/incoming-transfers', ''],
    ['/admin/incoming-transfers', '?status=matched'],
    ['/admin/orders', '?order_no=x'],
    ['/admin/orgs', ''],
    ['/admin/orgs', '?status=active'],
    ['/admin/orgs', '?tax_id_review=false'],
  ])('sorgulu yönetim biçimi yalnız birebir sorguyla: %s%s', (path, search) =>
    expect(appLinkRedirect(path, search)).toBeUndefined(),
  );

  it('her güncel org biçimi oturumlu çözücüye gider (tür bilinmez; WEB-061), eski biçimler gitmez', () => {
    for (const { pattern, audience, legacy } of linkPathCatalog) {
      if (audience !== 'org') continue;
      const path = sample(pattern);
      const match = matchAppLink(path)!;
      if (pattern.startsWith('/orgs/')) {
        expect(needsOrgKind(match), pattern).toBe(true);
        expect(appLinkRedirect(path, '?utm=x'), pattern).toBe(`/bildirim-ac${path}`);
      } else {
        expect(legacy || pattern.startsWith('/admin/'), pattern).toBe(true);
        expect(needsOrgKind(match), pattern).toBe(false);
      }
    }
    expect(isProtectedPath(`/bildirim-ac/orgs/${ID}`)).toBe(true);
    // Çözücü yolu katalog biçimi değildir (döngü yok).
    expect(matchAppLink(`/bildirim-ac/orgs/${ID}`)).toBeUndefined();
  });

  it.each([`/orgs/${ID}/contact-requests/${ID2}`, `/orgs/${ID}`, `/orgs/${ID}/orders/${ID2}`])(
    'org yolu çözücüye: %s',
    (path) => {
      expect(appLinkRedirect(path)).toBe(`/bildirim-ac${path}`);
    },
  );

  it.each([
    `/orgs/not-a-uuid`,
    `/orgs/${ID}/orders`,
    `/orders/${ID}`,
    `/clubs/${ID}`,
    '/kulupler/odtu-robotik',
    '/panel',
  ])('web karşılığı olmayan ya da zaten web yolu: yönlendirme yok (%s)', (path) => {
    expect(appLinkRedirect(path)).toBeUndefined();
  });

  it('hiçbir katalog kaynağı web rotası değildir (döngü yok); hedefler Türkçe rotalar', () => {
    for (const { pattern } of linkPathCatalog) {
      const href = appLinkHref(sample(pattern), { platformRoles: ROLES_UNKNOWN });
      if (!href) continue;
      const [path, search] = href.split('?');
      expect(appLinkRedirect(path!, search ? `?${search}` : '')).toBeUndefined();
      expect(href.startsWith('/') && !href.startsWith('//')).toBe(true);
    }
    expect(isProtectedPath('/me/registrations')).toBe(false);
  });
});

/** Web rotasının sayfa dosyası var mı (`src/app/[locale]/(grup)/…/page.tsx`; dinamik bölüm `[ad]`). */
function hasPage(href: string): boolean {
  const app = join(__dirname, '..', 'app', '[locale]');
  const roots = readdirSync(app).filter((d) => d.startsWith('('));
  const segments = href.split('?')[0]!.split('/').filter(Boolean);
  return roots.some((root) => {
    let dir = join(app, root);
    for (const seg of segments) {
      const next = existsSync(join(dir, seg))
        ? seg
        : readdirSync(dir).find((d) => d.startsWith('[') && !d.startsWith('[...'));
      if (!next) return false;
      dir = join(dir, next);
    }
    return existsSync(join(dir, 'page.tsx'));
  });
}

describe('yönetim bildirim bağlantıları (WEB-032)', () => {
  const adminPatterns = linkPathCatalog.filter(({ pattern }) => pattern.startsWith('/admin/'));
  const all = { platformRoles: PLATFORM_ROLES };

  it('katalogdaki her /admin biçimi bir rolde var olan yönetim sayfasına gider', () => {
    expect(adminPatterns.length).toBeGreaterThan(0);
    for (const { pattern } of adminPatterns) {
      const href = appLinkHref(sample(pattern), all);
      expect(href, pattern).toMatch(/^\/admin\//);
      expect(hasPage(href!), `${pattern} → ${href}`).toBe(true);
    }
  });

  it('rolsüz okurda (ya da rol bağlamı yokken) hiçbir yönetim bağlantısı yok', () => {
    for (const { pattern } of adminPatterns) {
      expect(appLinkHref(sample(pattern), { platformRoles: [] }), pattern).toBeUndefined();
      expect(appLinkHref(sample(pattern)), pattern).toBeUndefined();
    }
  });

  it('bağlantı gezinme tablosundaki rolle (canHint): ekranı göremeyen rolde yok', () => {
    const fin = { platformRoles: ['finance_admin'] };
    const mod = { platformRoles: ['moderator'] };
    expect(appLinkHref(`/admin/refund-requests/${ID}`, fin)).toBe(
      `/admin/finans/iade-talepleri/${ID}`,
    );
    expect(appLinkHref(`/admin/refund-requests/${ID}`, mod)).toBeUndefined();
    expect(appLinkHref(`/admin/reports/${ID}`, mod)).toBe(`/admin/moderasyon/sikayetler/${ID}`);
    expect(appLinkHref(`/admin/reports/${ID}`, fin)).toBeUndefined();
    expect(appLinkHref('/admin/platform-roles', { platformRoles: ['dpo'] })).toBe(
      '/admin/platform-rolleri',
    );
    expect(appLinkHref('/admin/platform-roles', mod)).toBeUndefined();
    expect(appLinkHref(`/admin/clubs/${ID}`, { platformRoles: ['support'] })).toBe(
      `/admin/kuruluslar/${ID}`,
    );
    // Fatura listesi finans + pad; kuruluş listesi mod/sup/pad (BE-144).
    expect(appLinkHref(`/admin/invoices/${ID}`, fin)).toBe('/admin/finans/faturalar');
    expect(appLinkHref(`/admin/invoices/${ID}`, mod)).toBeUndefined();
    expect(appLinkHref('/admin/orgs?status=pending_review', mod)).toBe(
      '/admin/kuruluslar?durum=pending_review',
    );
    expect(appLinkHref('/admin/orgs?status=pending_review', fin)).toBeUndefined();
    // Vergi kimliği incelemesi (BE-206, WEB-091): aynı liste, süzgeçli kuyruk; mod/sup/pad.
    expect(appLinkHref('/admin/orgs?tax_id_review=true', mod)).toBe(
      '/admin/kuruluslar?vergi-incelemesi=1',
    );
    expect(appLinkHref('/admin/orgs?tax_id_review=true', fin)).toBeUndefined();
  });

  it.each([
    [`/admin/payouts/${ID}`, `/admin/finans/hakedisler/${ID}`],
    [`/admin/refunds/${ID}`, '/admin/finans/iadeler'],
    [`/admin/club-claims/${ID}`, '/admin/sahiplik-talepleri'],
    ['/admin/orders?order_no=KR0123ABCD', '/admin/finans/siparisler'],
    ['/admin/incoming-transfers?status=unmatched', '/admin/finans/gelen-havaleler?durum=unmatched'],
    ['/admin/bank-accounts', '/admin/finans/banka-hesaplari'],
    ['/admin/collection-accounts', '/admin/finans/tahsilat-hesaplari'],
    ['/admin/audit-events', '/admin/denetim'],
    ['/admin/breaches', '/admin/kvkk/ihlaller'],
    ['/admin/commerce-policies', '/admin/katalog/ticaret-politikalari'],
    ['/admin/offerings', '/admin/katalog/teklifler'],
    [`/admin/invoices/${ID}`, '/admin/finans/faturalar'],
    ['/admin/orgs?status=pending_review', '/admin/kuruluslar?durum=pending_review'],
    ['/admin/orgs?tax_id_review=true', '/admin/kuruluslar?vergi-incelemesi=1'],
  ])('%s → %s', (path, href) => expect(appLinkHref(path, all)).toBe(href));
});
