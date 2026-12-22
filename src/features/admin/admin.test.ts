import { describe, expect, it } from 'vitest';

import type {
  OldestWaitingDTO,
  AccountActionDTO,
  AdminUserDTO,
  CatalogServiceDTO,
  PlatformRoleAssignmentDTO,
} from '@/lib/api/generated/model';
import { ADMIN_PATH, ADMIN_PATHS, isProtectedPath } from '@/lib/routes';

import {
  ACCESS_REASON_HEADER,
  breakGlassHeaders,
  breakGlassSchema,
  encodeHeaderText,
  normalizeReasonText,
  TICKET_REF_HEADER,
} from './break-glass';
import { normalizeEduDomain } from './directory/domain';
import { FINANCE_NAV } from './finance/nav';
import {
  accountActionHint,
  openedRequest,
  isOwnOffering,
  pendingAccountActions,
  roleNeedsSecondEye,
  roleRowHint,
} from './four-eyes';
import { postModerationActions } from './moderation/model';
import {
  ADMIN_NAV,
  adminNavActions,
  adminNavGroups,
  allNavItems,
  INGEST_RUNS_PATH,
  navCount,
  navHrefs,
  QUEUE_ALERT_AT,
} from './nav';
import { KVKK_NAV } from './privacy/nav';
import { canHint, platformRolesOf } from './roles';
import {
  createServiceBody,
  createServiceSchema,
  serviceDefaults,
  updateServiceBody,
  updateServiceSchema,
} from './catalog/service-model';

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';
const TARGET = '0190a000-0000-7000-8000-0000000000a3';

/** Rolün gördüğü menü: grup anahtarları ve öğe anahtarları (alttakiler dahil). */
function menu(roles: string[]) {
  const nav = adminNavGroups(roles);
  return {
    groups: nav.groups.map((g) => g.key),
    items: [...nav.groups.flatMap((g) => g.items), ...nav.footer].map((i) => i.key),
  };
}

describe('yönetim menüsü (ipucu; 07 §3.4)', () => {
  it('menü 23 öğe: Genel bakış, 5 grup, altta Denetim kaydı ve Ayarlar', () => {
    expect(ADMIN_NAV.groups.map((g) => g.key)).toEqual([
      null,
      'queues',
      'people',
      'ingest',
      'finance',
      'kvkk',
    ]);
    expect(allNavItems().map((i) => i.key)).toEqual([
      'overview',
      'verification',
      'moderation',
      'offerings',
      'users',
      'orgs',
      'talent',
      'ingestQueue',
      'ingestSources',
      'ingestRuns',
      'orders',
      'payments',
      'refunds',
      'payouts',
      'receivables',
      'invoices',
      'ledger',
      'parties',
      'dataRequests',
      'breaches',
      'notices',
      'audit',
      'settings',
    ]);
    expect(ADMIN_NAV.groups.find((g) => g.key === 'finance')).toBe(FINANCE_NAV);
    expect(ADMIN_NAV.groups.find((g) => g.key === 'kvkk')).toBe(KVKK_NAV);
  });

  it('platform rolü olmayana menü yok', () => {
    expect(adminNavGroups([])).toEqual({ groups: [], footer: [] });
    expect(adminNavGroups(['club_admin'])).toEqual({ groups: [], footer: [] });
  });

  it('finans yöneticisi yalnız Finans grubunu görür (+ Genel bakış, altta Ayarlar: hesaplar, hizmetler)', () => {
    const fin = menu(['finance_admin']);
    expect(fin.groups).toEqual([null, 'finance']);
    expect(fin.items).toEqual([
      'overview',
      'orders',
      'payments',
      'refunds',
      'payouts',
      'receivables',
      'invoices',
      'ledger',
      'parties',
      'settings',
    ]);
    const settings = adminNavGroups(['finance_admin']).footer[0]!;
    expect(settings.tabs.map((t) => t.key)).toEqual([
      'services',
      'commercePolicies',
      'bankAccounts',
      'collectionAccounts',
      'integrations',
    ]);
    expect(settings.href).toBe(ADMIN_PATHS.services);
  });

  it('platform yöneticisi talent ve metinler dışında her öğeyi görür; rol başına 03 §5 hücreleri', () => {
    // Talent yalnız talent denetçisinin (Y1), aydınlatma metinleri yalnız DPO'nun.
    expect(menu(['platform_admin']).items).toEqual(
      allNavItems()
        .map((i) => i.key)
        .filter((key) => key !== 'talent' && key !== 'notices'),
    );
    expect(menu(['moderator'])).toEqual({
      groups: [null, 'queues', 'people'],
      items: ['overview', 'verification', 'moderation', 'orgs'],
    });
    // Moderatör doğrulamada yalnız vergi kimliği listesini görür (orgList); öğenin adresi o sekme.
    const verification = adminNavGroups(['moderator']).groups[1]!.items[0]!;
    expect(verification.tabs.map((t) => t.key)).toEqual(['taxIdReviews']);
    expect(verification.href).toBe('/admin/kuruluslar?vergi-incelemesi=1');
    expect(menu(['support']).items).toEqual([
      'overview',
      'verification',
      'users',
      'orgs',
      'orders',
      'settings',
    ]);
    expect(menu(['dpo']).items).toEqual([
      'overview',
      'users',
      'dataRequests',
      'breaches',
      'notices',
      'audit',
      'settings',
    ]);
    expect(menu(['talent_auditor']).items).toEqual(['overview', 'talent', 'settings']);
  });

  it('sekmeli öğenin adresi rolün ilk sekmesi; Genel bakış yalnız kendisi; yollar korumalı /admin altında', () => {
    const pad = adminNavGroups(['platform_admin']);
    const overview = pad.groups[0]!.items[0]!;
    expect(overview).toMatchObject({ key: 'overview', href: ADMIN_PATH, exact: true });
    const moderation = pad.groups[1]!.items[1]!;
    expect(moderation.href).toBe(ADMIN_PATHS.reviewQueue);
    expect(moderation.tabs.map((t) => t.href)).toEqual([
      ADMIN_PATHS.reviewQueue,
      ADMIN_PATHS.reports,
      ADMIN_PATHS.moderationActions,
    ]);
    for (const href of allNavItems().flatMap(navHrefs)) {
      expect(href === ADMIN_PATH || href.startsWith(`${ADMIN_PATH}/`)).toBe(true);
      expect(isProtectedPath(href)).toBe(true);
    }
    expect(INGEST_RUNS_PATH).toBe('/admin/toplama/cekimler');
    expect(ADMIN_PATHS.user(TARGET)).toBe(`/admin/kullanicilar/${TARGET}`);
    expect(ADMIN_PATHS.report(TARGET)).toBe(`/admin/moderasyon/sikayetler/${TARGET}`);
  });

  it('kuyruk sayacı: Go’nun saydıklarının toplamı, null sayılmaz, 0 gösterilmez, eşikte kırmızı', () => {
    const stats = {
      oldest_waiting_at: {} as OldestWaitingDTO,
      org_reviews: 3,
      tax_id_reviews: 1,
      club_claims: null,
      content_reports: 0,
      kvkk_requests: 25,
      student_documents: 4,
    };
    expect(navCount(['student_documents', 'club_claims', 'tax_id_reviews'], stats)).toEqual({
      value: 5,
      alert: false,
    });
    expect(navCount(['content_reports'], stats)).toBeUndefined();
    expect(navCount(['kvkk_requests'], stats)).toEqual({ value: 25, alert: true });
    expect(navCount(['kvkk_requests'], { ...stats, kvkk_requests: QUEUE_ALERT_AT - 1 })).toEqual({
      value: QUEUE_ALERT_AT - 1,
      alert: false,
    });
    expect(navCount(undefined, stats)).toBeUndefined();
    expect(navCount(['kvkk_requests'], null)).toBeUndefined();
  });

  it('⌘K eylemleri rol ipucuyla', () => {
    expect(adminNavActions(['platform_admin']).map((a) => a.key)).toEqual([
      'newClub',
      'newBreach',
      'newLegalParty',
    ]);
    expect(adminNavActions(['dpo']).map((a) => a.key)).toEqual([
      'newDataRequest',
      'newBreach',
      'newNotice',
    ]);
    expect(adminNavActions(['support'])).toEqual([]);
  });

  it('bilinmeyen rol ipucuna girmez; eylem ipucu', () => {
    expect(platformRolesOf(['dpo', 'staff', 'root'])).toEqual(['dpo']);
    expect(canHint(['support'], 'userSuspend')).toBe(false);
    expect(canHint(['platform_admin'], 'userSuspend')).toBe(true);
    expect(canHint(['finance_admin'], 'serviceAccountingReview')).toBe(true);
    expect(canHint(['platform_admin'], 'serviceAccountingReview')).toBe(false);
  });
});

describe('break-glass gerekçesi (UTF-8 başlık, RFC 8187)', () => {
  it('metin Go textx.NormalizeText gibi normalleşir: Türkçe korunur, boşluk tekleşir, NFC', () => {
    expect(normalizeReasonText('  Kullanıcı şifre sıfırlama\ntalebi #123 ')).toBe(
      'Kullanıcı şifre sıfırlama talebi #123',
    );
    expect(normalizeReasonText('İĞÜŞÖÇ ığüşöç')).toBe('İĞÜŞÖÇ ığüşöç');
    expect(normalizeReasonText('cafe\u0301 su\u200bnum')).toBe('café sunum');
    expect(normalizeReasonText('destek 🙂 kaydı')).toBe('destek 🙂 kaydı');
  });

  it('kontrol ya da yön (bidi) karakteri gönderilmez (Go 422)', () => {
    expect(normalizeReasonText('gerekçe\u0000 metni')).toBeUndefined();
    expect(normalizeReasonText('gerekçe \u202emetni')).toBeUndefined();
    expect(normalizeReasonText('gerekçe \u2066metni')).toBeUndefined();
  });

  it("başlık değeri UTF-8'' + yüzde kodlu metin; attr-char olmayan '()* de kodlanır", () => {
    expect(encodeHeaderText('Şikâyet #42')).toBe("UTF-8''%C5%9Eik%C3%A2yet%20%2342");
    expect(encodeHeaderText("o'(x)*!")).toBe("UTF-8''o%27%28x%29%2A!");
    const text = 'Kullanıcı ğüşöç İ 🙂 50% + &';
    expect(decodeURIComponent(encodeHeaderText(text).slice("UTF-8''".length))).toBe(text);
    expect(encodeHeaderText(text)).toMatch(/^UTF-8''[\x21-\x7e]*$/);
  });

  it('şema: 10–500 karakter (kod noktası), kayıt no isteğe bağlı ASCII; başlıklar yalnız doluysa', () => {
    const schema = breakGlassSchema();
    expect(schema.safeParse({ reason: 'kisa', ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: 'ş'.repeat(500), ticket_ref: '' }).success).toBe(true);
    expect(schema.safeParse({ reason: '🙂'.repeat(500), ticket_ref: '' }).success).toBe(true);
    expect(schema.safeParse({ reason: 'x'.repeat(501), ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: '', ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: '   \n  ', ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: 'gerekçe \u202emetni', ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: 'Gerekçe yeterli', ticket_ref: 'DST-ş' }).success).toBe(
      false,
    );
    const ok = schema.parse({ reason: ' Şikâyet  #42 inceleniyor ', ticket_ref: '' });
    expect(ok).toEqual({ reason: 'Şikâyet #42 inceleniyor', ticket_ref: undefined });
    expect(breakGlassHeaders(ok)).toEqual({
      [ACCESS_REASON_HEADER]: encodeHeaderText('Şikâyet #42 inceleniyor'),
    });
    expect(breakGlassHeaders({ reason: 'Gerekçe yeterli uzun', ticket_ref: 'DST-9' })).toEqual({
      [ACCESS_REASON_HEADER]: "UTF-8''Gerek%C3%A7e%20yeterli%20uzun",
      [TICKET_REF_HEADER]: 'DST-9',
    });
    const optional = breakGlassSchema({ optionalReason: true });
    expect(optional.parse({ reason: '', ticket_ref: '' })).toEqual({
      reason: undefined,
      ticket_ref: undefined,
    });
    expect(breakGlassHeaders({})).toEqual({});
  });
});

const assignment = (over: Partial<PlatformRoleAssignmentDTO>): PlatformRoleAssignmentDTO => ({
  assignment_id: '0190a000-0000-7000-8000-0000000000r1',
  role: 'finance_admin',
  status: 'pending',
  reason: 'Ekibe katıldı',
  requested_at: '2026-10-26T08:00:00Z',
  requested_by: OTHER,
  user: { user_id: TARGET, first_name: 'Ada' },
  ...over,
});

describe('dört göz gösterimi', () => {
  it('kendi açtığın isteği onaylama düğmesi yok, geri çekebilirsin', () => {
    expect(roleRowHint(assignment({ requested_by: ME }), ME)).toEqual({
      steps: ['withdraw'],
      waiting: 'ownRequest',
    });
    expect(roleRowHint(assignment({}), ME)).toEqual({ steps: ['approve', 'reject'] });
  });

  it('geri alma: başlatan beklenir, başkası onaylar; yürürlükteki rol geri alınabilir', () => {
    const pending = assignment({ status: 'revoke_pending', revoke_requested_by: ME });
    expect(roleRowHint(pending, ME)).toEqual({ steps: [], waiting: 'ownRevoke' });
    expect(roleRowHint({ ...pending, revoke_requested_by: OTHER }, ME)).toEqual({
      steps: ['confirmRevoke'],
    });
    expect(roleRowHint(assignment({ status: 'active' }), ME)).toEqual({ steps: ['revoke'] });
    expect(roleRowHint(assignment({ status: 'revoked' }), ME)).toEqual({ steps: [] });
  });

  it('kendi rolünde hiçbir adım yok', () => {
    const own = assignment({ user: { user_id: ME } });
    expect(roleRowHint(own, ME)).toEqual({ steps: [], waiting: 'self' });
    expect(roleRowHint({ ...own, status: 'active' }, ME)).toEqual({
      steps: [],
      waiting: undefined,
    });
  });

  it('ayrıcalıklı roller ikinci onay ister', () => {
    expect(roleNeedsSecondEye('platform_admin')).toBe(true);
    expect(roleNeedsSecondEye('talent_auditor')).toBe(true);
    expect(roleNeedsSecondEye('moderator')).toBe(false);
    expect(accountActionHint({ user_id: TARGET, platform_roles: ['dpo'] }, ME)).toEqual({
      self: false,
      privileged: false,
    });
    expect(accountActionHint({ user_id: ME, platform_roles: ['finance_admin'] }, ME)).toEqual({
      self: true,
      privileged: true,
    });
  });

  it('202 açılan isteği taşır; 200/204 işlem yapıldı', () => {
    const request: AccountActionDTO = {
      request_id: '0190a000-0000-7000-8000-0000000000q1',
      action: 'suspend',
      status: 'pending',
      reason: 'Hesap ele geçirilmiş olabilir',
      requested_by: ME,
      requested_at: '2026-10-26T08:00:00Z',
      expires_at: '2026-10-27T08:00:00Z',
      user_id: TARGET,
    };
    const headers = new Headers();
    const target = { user_id: TARGET, pending_actions: [] } as unknown as AdminUserDTO;
    expect(
      openedRequest({ status: 202, data: { ...target, pending_action: request }, headers }),
    ).toBe(request);
    expect(openedRequest({ status: 202, data: request, headers })).toBe(request);
    expect(openedRequest({ status: 200, data: target, headers })).toBeUndefined();
    expect(openedRequest({ status: 204, data: request, headers })).toBeUndefined();
  });

  it('açık istekler: işlem başına, kendi isteğin işaretli, bekleyen dışındakiler yok', () => {
    const base: AccountActionDTO = {
      request_id: 'r1',
      action: 'suspend',
      status: 'pending',
      reason: 'Gerekçe metni',
      requested_by: ME,
      requested_at: '2026-10-26T08:00:00Z',
      expires_at: '2026-10-27T08:00:00Z',
      user_id: TARGET,
    };
    const other = { ...base, request_id: 'r2', action: 'reset_mfa' as const, requested_by: OTHER };
    const expired = {
      ...base,
      request_id: 'r3',
      action: 'revoke_sessions' as const,
      status: 'expired' as const,
    };
    expect(pendingAccountActions([base, other, expired], ME)).toEqual({
      suspend: { ...base, own: true },
      reset_mfa: { ...other, own: false },
    });
    expect(pendingAccountActions([], ME)).toEqual({});
  });

  it('teklif kuyruğu: oluşturan kendi teklifine karar vermez; bilgi yoksa Go karar verir', () => {
    expect(isOwnOffering({ approval: { created_by: ME } }, ME)).toBe(true);
    expect(isOwnOffering({ approval: { created_by: OTHER } }, ME)).toBe(false);
    expect(isOwnOffering({}, ME)).toBe(false);
  });
});

describe('moderasyon ve dizin kuralları', () => {
  it('gönderi eylemleri duruma göre', () => {
    expect(postModerationActions('pending_review')).toEqual(['approve', 'remove']);
    expect(postModerationActions('published')).toEqual(['hide', 'remove']);
    expect(postModerationActions('hidden')).toEqual(['restore', 'remove']);
    expect(postModerationActions('removed')).toEqual(['restore']);
    expect(postModerationActions('draft')).toEqual([]);
  });

  it('e-posta alan adı yol parametresi katı biçimde', () => {
    expect(normalizeEduDomain(' ITU.edu.tr ')).toBe('itu.edu.tr');
    expect(normalizeEduDomain('ogr.metu.edu.tr')).toBe('ogr.metu.edu.tr');
    expect(normalizeEduDomain('gmail.com')).toBeUndefined();
    expect(normalizeEduDomain('itu.edu.tr/../users')).toBeUndefined();
    expect(normalizeEduDomain('a..edu.tr')).toBeUndefined();
    expect(normalizeEduDomain('-x.edu.tr')).toBeUndefined();
  });
});

describe('hizmet formu gövdesi', () => {
  const service: CatalogServiceDTO = {
    service_id: '0190a000-0000-7000-8000-0000000000s1',
    code: 'booth_basic',
    name: 'Stant',
    category: 'booth',
    fulfillment_type: 'event_bound',
    default_vat_rate_bp: 2000,
    vat_class: 'standard',
    description: 'Etkinlikte stant',
    accounting_reviewed_at: '2026-10-01T00:00:00Z',
    accounting_reviewed_ref: 'MM-1',
    active: true,
  };

  it('güncelleme yalnız değişeni gönderir; boşaltılan metin clear listesine', () => {
    const values = updateServiceSchema.parse({
      ...serviceDefaults(service),
      description: '',
      default_vat_rate_bp: '1000',
      accounting_reviewed_ref: '',
    });
    expect(
      updateServiceBody(
        values,
        { description: true, default_vat_rate_bp: true, accounting_reviewed_ref: true },
        false,
      ),
    ).toEqual({ default_vat_rate_bp: 1000, clear: ['description_tr'] });
    expect(
      updateServiceBody(values, { description: true, accounting_reviewed_ref: true }, true),
    ).toEqual({ clear: ['description_tr', 'accounting_reviewed_ref'] });
  });

  it('yeni hizmet: boş alan yok, müşavir alanları yalnız finans yöneticisinde; şablon JSON nesnesi', () => {
    const values = createServiceSchema.parse({
      code: 'targeted_post_5',
      fulfillment_type: 'platform_native',
      ...serviceDefaults(),
      name: 'Hedefli gönderi paketi',
      category: 'targeted_post_quota',
      entitlement_template: '{"feature":"targeted_post","kind":"quota","quantity_per_unit":5}',
    });
    expect(createServiceBody(values, false)).toEqual({
      code: 'targeted_post_5',
      fulfillment_type: 'platform_native',
      name: 'Hedefli gönderi paketi',
      category: 'targeted_post_quota',
      vat_class: 'standard',
      active: true,
      entitlement_template: { feature: 'targeted_post', kind: 'quota', quantity_per_unit: 5 },
    });
    expect(createServiceBody(values, true)).toMatchObject({ accounting_reviewed: false });
    expect(
      createServiceSchema.safeParse({
        ...serviceDefaults(),
        code: 'x_y_z',
        entitlement_template: '[1]',
      }).success,
    ).toBe(false);
  });
});
