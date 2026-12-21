import { describe, expect, it, vi } from 'vitest';

import { notificationHref, orgKindLookup } from './link';

const CLUB = '0192f0a4-1111-7000-8000-000000000001';
const R = '0192f0a4-1111-7000-8000-000000000002';
const COMPANY = '0192f0a4-1111-7000-8000-000000000003';
const UNI = '0192f0a4-1111-7000-8000-000000000004';
const E = '0192f0a4-1111-7000-8000-000000000005';
const ctx = (clubSlug = vi.fn()) => ({ clubSlug });

describe('notificationHref', () => {
  it('katalog biçimi tek tablodan Türkçe rotaya', async () => {
    const lookup = vi.fn();
    expect(await notificationHref(`/me/registrations/${R}`, ctx(lookup))).toBe(`/biletler/${R}`);
    expect(await notificationHref('/clubs/by-slug/odtu-robotik', ctx(lookup))).toBe(
      '/kulupler/odtu-robotik',
    );
    expect(lookup).not.toHaveBeenCalled();
  });

  it('yönetim bağlantısı yalnız ekranın platform rolü olan okurda (WEB-032)', async () => {
    const path = `/admin/refund-requests/${R}`;
    expect(await notificationHref(path, { ...ctx(), platformRoles: ['finance_admin'] })).toBe(
      `/admin/finans/iade-talepleri/${R}`,
    );
    expect(await notificationHref(path, { ...ctx(), platformRoles: [] })).toBeUndefined();
    expect(
      await notificationHref(path, { ...ctx(), platformRoles: ['moderator'] }),
    ).toBeUndefined();
    expect(await notificationHref(path, ctx())).toBeUndefined();
  });

  it('eski /clubs/{club_org_id}: slug getClub ile bulunur', async () => {
    const lookup = vi.fn(async () => 'odtu-robotik');
    expect(await notificationHref(`/clubs/${CLUB}`, { clubSlug: lookup })).toBe(
      '/kulupler/odtu-robotik',
    );
    expect(lookup).toHaveBeenCalledWith(CLUB);
  });

  it('eski biçimde kulüp bulunamazsa ya da okuma hata verirse bağlantı yok', async () => {
    expect(
      await notificationHref(`/clubs/${CLUB}`, { clubSlug: async () => undefined }),
    ).toBeUndefined();
    expect(
      await notificationHref(`/clubs/${CLUB}`, {
        clubSlug: () => Promise.reject(new Error('ağ')),
      }),
    ).toBeUndefined();
  });

  it.each([
    undefined,
    '',
    `/events/${CLUB}/registrations/${R}`, // eski kayıt biçimi: org kimliği yok
    `/orgs/${CLUB}/sales`, // okur bu org'un üyesi değil: panel türü bilinmez
    '/admin/review-queue',
    `/orders/${R}`, // eski sipariş biçimi (BE-144 öncesi): org kimliği yok
    `/orders/${R}/payment-instructions`,
    `/invoices/${R}`,
    `/orgs/${CLUB}`, // üye olunmayan org
    `/orgs/${COMPANY}/orders/${R}`,
    `/orgs/${COMPANY}/invoices/${R}`,
    '/admin/orgs?status=pending_review', // rol bağlamı yok
    '/clubs/ODTU',
    '//evil.example',
    `/me/registrations/${R}/../../x`,
  ])('web karşılığı olmayan ya da biçim dışı yol bağlantı olmaz: %s', async (path) => {
    const lookup = vi.fn();
    expect(await notificationHref(path, ctx(lookup))).toBeUndefined();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('org biçimleri okurun üyelik türüne göre doğru panele', async () => {
    const orgKind = orgKindLookup([
      { org_id: CLUB, org_kind: 'club' },
      { org_id: COMPANY, org_kind: 'company' },
      { org_id: UNI, org_kind: 'university' },
    ]);
    const href = (path: string) => notificationHref(path, { clubSlug: vi.fn(), orgKind });
    expect(await href(`/orgs/${CLUB}/events/${E}/registrations/${R}`)).toBe(
      `/kulup/${CLUB}/etkinlikler/${E}/kayitlar/${R}`,
    );
    expect(await href(`/orgs/${CLUB}/sales`)).toBe(`/kulup/${CLUB}/satislar`);
    expect(await href(`/orgs/${CLUB}/payouts/${R}`)).toBe(
      `/kulup/${CLUB}/odemeler/hakedisler/${R}`,
    );
    expect(await href(`/orgs/${CLUB}/payees/${R}`)).toBe(
      `/kulup/${CLUB}/odemeler/alacaklilar/${R}`,
    );
    expect(await href(`/orgs/${CLUB}/posts`)).toBe(`/kulup/${CLUB}/duyurular`);
    // Üniversite üyesinin satıcı bildirimleri üniversite paneline (WEB-029).
    expect(await href(`/orgs/${UNI}/sales`)).toBe(`/universite/${UNI}/satislar`);
    expect(await href(`/orgs/${UNI}/payouts/${R}`)).toBe(
      `/universite/${UNI}/odemeler/hakedisler/${R}`,
    );
    expect(await href(`/orgs/${UNI}/offering-approvals`)).toBe(
      `/universite/${UNI}/teklif-onaylari`,
    );
    expect(await href(`/orgs/${COMPANY}/contact-requests/${R}`)).toBe(
      `/sirket/${COMPANY}/kesif/iletisim-talepleri/${R}`,
    );
    expect(await href(`/orgs/${COMPANY}/conversations/${R}`)).toBe(
      `/sirket/${COMPANY}/konusmalar/${R}`,
    );
    // Kuruluşlu sipariş/fatura/ana sayfa (BE-144, WEB-039).
    expect(await href(`/orgs/${COMPANY}/orders/${R}`)).toBe(`/sirket/${COMPANY}/siparisler/${R}`);
    expect(await href(`/orgs/${COMPANY}/orders/${R}/payment-instructions`)).toBe(
      `/sirket/${COMPANY}/siparisler/${R}/odeme`,
    );
    expect(await href(`/orgs/${COMPANY}/invoices/${R}`)).toBe(`/sirket/${COMPANY}/faturalar/${R}`);
    expect(await href(`/orgs/${CLUB}/invoices/${R}`)).toBe(`/kulup/${CLUB}/faturalar/${R}`);
    expect(await href(`/orgs/${UNI}/invoices/${R}`)).toBe(`/universite/${UNI}/faturalar/${R}`);
    expect(await href(`/orgs/${COMPANY}`)).toBe(`/sirket/${COMPANY}`);
    expect(await href(`/orgs/${CLUB}`)).toBe(`/kulup/${CLUB}`);
    // Yabancı org (okur üye değil) ve eski biçim: bağlantı yok.
    expect(await href(`/orgs/${E}/orders/${R}`)).toBeUndefined();
    expect(await href(`/orgs/${E}`)).toBeUndefined();
    expect(await href(`/orders/${R}`)).toBeUndefined();
    // Türün panelinde karşılığı yok: bağlantı yok.
    expect(await href(`/orgs/${CLUB}/orders/${R}`)).toBeUndefined();
    expect(await href(`/orgs/${COMPANY}/sales`)).toBeUndefined();
    expect(await href(`/orgs/${UNI}/posts`)).toBeUndefined();
  });

  it('ingest.suggestions_ready: kulüp üyesine panelin etkinlik önerileri sayfası (WEB-092)', async () => {
    const orgKind = orgKindLookup([
      { org_id: CLUB, org_kind: 'club' },
      { org_id: COMPANY, org_kind: 'company' },
    ]);
    const href = (path: string, kind?: string) =>
      notificationHref(path, { ...ctx(), orgKind }, kind);
    expect(await href(`/orgs/${CLUB}`, 'ingest.suggestions_ready')).toBe(
      `/kulup/${CLUB}/etkinlik-onerileri`,
    );
    // Başka tür, kulüp olmayan org ya da üye olmadığı org: olağan eşleme.
    expect(await href(`/orgs/${CLUB}`, 'orgs.org_verified')).toBe(`/kulup/${CLUB}`);
    expect(await href(`/orgs/${COMPANY}`, 'ingest.suggestions_ready')).toBe(`/sirket/${COMPANY}`);
    expect(await href(`/orgs/${E}`, 'ingest.suggestions_ready')).toBeUndefined();
  });

  it.each(['orgs.org_suspended', 'orgs.org_reactivated'])(
    '%s: kurumun kendi panelinin ana sayfası, askı bandı orada (BE-252, WEB-134)',
    async (kind) => {
      const orgKind = orgKindLookup([
        { org_id: CLUB, org_kind: 'club' },
        { org_id: COMPANY, org_kind: 'company' },
        { org_id: UNI, org_kind: 'university' },
      ]);
      const href = (orgId: string) =>
        notificationHref(`/orgs/${orgId}`, { ...ctx(), orgKind }, kind);
      expect(await href(CLUB)).toBe(`/kulup/${CLUB}`);
      expect(await href(COMPANY)).toBe(`/sirket/${COMPANY}`);
      expect(await href(UNI)).toBe(`/universite/${UNI}`);
      // Artık üye olmayan alıcı: bağlantı yok, metin kalır.
      expect(await href(E)).toBeUndefined();
    },
  );

  it('pipeline.* (BE-288): data.item_id → izleme kaydı, sabah özeti → bugünün adımları (WEB-188)', async () => {
    const orgKind = orgKindLookup([
      { org_id: CLUB, org_kind: 'club' },
      { org_id: COMPANY, org_kind: 'company' },
    ]);
    const href = (path: string, kind: string, data?: Record<string, string>) =>
      notificationHref(path, { ...ctx(), orgKind }, kind, data);
    expect(await href(`/orgs/${COMPANY}`, 'pipeline.event_cancelled', { item_id: R })).toBe(
      `/sirket/${COMPANY}/etkinlikler/takip/${R}`,
    );
    expect(await href(`/orgs/${COMPANY}`, 'pipeline.event_rescheduled', { item_id: R })).toBe(
      `/sirket/${COMPANY}/etkinlikler/takip/${R}`,
    );
    expect(await href(`/orgs/${COMPANY}`, 'pipeline.due_steps', { count: '3' })).toBe(
      `/sirket/${COMPANY}/etkinlikler/takip?gorunum=liste&adim=bugun&sirala=sonraki-adim`,
    );
    // Biçim dışı kimlik, kimliksiz iptal, şirket olmayan ya da üye olunmayan org: olağan eşleme.
    expect(await href(`/orgs/${COMPANY}`, 'pipeline.event_cancelled', { item_id: 'x' })).toBe(
      `/sirket/${COMPANY}`,
    );
    expect(await href(`/orgs/${COMPANY}`, 'pipeline.event_cancelled')).toBe(`/sirket/${COMPANY}`);
    expect(await href(`/orgs/${CLUB}`, 'pipeline.event_cancelled', { item_id: R })).toBe(
      `/kulup/${CLUB}`,
    );
    expect(await href(`/orgs/${E}`, 'pipeline.due_steps')).toBeUndefined();
  });

  it('messaging.club_inquiry_* (BE-289): yazışma açıksa okurun tarafındaki talep, kapalıysa panelin ana sayfası (WEB-189)', async () => {
    const orgKind = orgKindLookup([
      { org_id: CLUB, org_kind: 'club' },
      { org_id: COMPANY, org_kind: 'company' },
      { org_id: UNI, org_kind: 'university' },
    ]);
    const href = (orgId: string, open: boolean, id = R) =>
      notificationHref(
        `/orgs/${orgId}`,
        { ...ctx(), orgKind, inquiriesOpen: async () => open },
        'messaging.club_inquiry_received',
        { club_inquiry_id: id },
      );
    expect(await href(CLUB, true)).toBe(`/kulup/${CLUB}/talepler/${R}`);
    expect(await href(UNI, true)).toBe(`/universite/${UNI}/talepler/${R}`);
    expect(await href(COMPANY, true)).toBe(`/sirket/${COMPANY}/konusmalar/kulupler/${R}`);
    expect(await href(CLUB, false)).toBe(`/kulup/${CLUB}`);
    expect(await href(CLUB, true, 'x')).toBe(`/kulup/${CLUB}`);
    expect(await href(E, true)).toBeUndefined();
  });

  it('paneli olmayan üyelik türü yok sayılır', () => {
    const orgKind = orgKindLookup([{ org_id: CLUB, org_kind: 'platform' }]);
    expect(orgKind(CLUB)).toBeUndefined();
    expect(orgKind(COMPANY)).toBeUndefined();
  });
});
