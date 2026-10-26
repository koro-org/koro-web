import { describe, expect, it } from 'vitest';

import type { CatalogServiceDTO, PlatformRoleAssignmentDTO } from '@/lib/api/generated/model';
import { ADMIN_PATH, ADMIN_PATHS, isProtectedPath } from '@/lib/routes';

import {
  ACCESS_REASON_HEADER,
  breakGlassHeaders,
  breakGlassSchema,
  TICKET_REF_HEADER,
  toHeaderText,
} from './break-glass';
import { normalizeEduDomain } from './directory/domain';
import { FINANCE_NAV } from './finance/nav';
import { accountActionHint, openedRequest, roleNeedsSecondEye, roleRowHint } from './four-eyes';
import { postModerationActions } from './moderation/model';
import { ADMIN_NAV, type AdminNavGroup, adminNavGroups, OPERATIONS_NAV } from './nav';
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

const keys = (groups: AdminNavGroup[]) => groups.flatMap((g) => g.items.map((i) => i.key));

describe('yönetim gezinmesi (ipucu)', () => {
  it('platform rolü olmayana bölüm yok', () => {
    expect(adminNavGroups([])).toEqual([]);
    expect(adminNavGroups(['club_admin'])).toEqual([]);
  });

  it('rol başına 03 §5 hücreleri', () => {
    expect(keys(adminNavGroups(['moderator'], OPERATIONS_NAV))).toEqual([
      'orgs',
      'reviewQueue',
      'reports',
      'moderationActions',
    ]);
    expect(keys(adminNavGroups(['dpo'], OPERATIONS_NAV))).toEqual([
      'users',
      'platformRoles',
      'formLintRules',
      'audit',
    ]);
    expect(keys(adminNavGroups(['support'], OPERATIONS_NAV))).toEqual([
      'users',
      'eduVerifications',
      'orgs',
      'clubClaims',
      'emailSuppressions',
    ]);
    expect(keys(adminNavGroups(['finance_admin'], OPERATIONS_NAV))).toEqual([
      'services',
      'commercePolicies',
      'integrations',
    ]);
    expect(adminNavGroups(['talent_auditor'], OPERATIONS_NAV)).toEqual([]);
    // Platform yöneticisi bütün operasyon bölümlerini görür.
    expect(keys(adminNavGroups(['platform_admin'], OPERATIONS_NAV))).toEqual(
      keys([...OPERATIONS_NAV]),
    );
    // Diğer alanların bölümleri de ADMIN_NAV'da (finans WEB-017: finance/finance.test.ts; KVKK/DPO WEB-018:
    // privacy/privacy.test.ts).
    expect(ADMIN_NAV).toEqual(
      expect.arrayContaining([...OPERATIONS_NAV, ...FINANCE_NAV, ...KVKK_NAV]),
    );
  });

  it('bölümler genişletilebilir; öğelerin hepsi korumalı /admin altında', () => {
    const extra: AdminNavGroup = {
      key: 'system',
      items: [{ key: 'audit', href: `${ADMIN_PATH}/x`, roles: ['finance_admin'] }],
    };
    expect(adminNavGroups(['finance_admin'], [...ADMIN_NAV, extra]).at(-1)).toEqual(extra);
    for (const item of ADMIN_NAV.flatMap((g) => g.items)) {
      expect(item.href.startsWith(`${ADMIN_PATH}/`)).toBe(true);
      expect(isProtectedPath(item.href)).toBe(true);
    }
    expect(ADMIN_PATHS.user(TARGET)).toBe(`/admin/kullanicilar/${TARGET}`);
    expect(ADMIN_PATHS.report(TARGET)).toBe(`/admin/moderasyon/sikayetler/${TARGET}`);
  });

  it('bilinmeyen rol ipucuna girmez; eylem ipucu', () => {
    expect(platformRolesOf(['dpo', 'staff', 'root'])).toEqual(['dpo']);
    expect(canHint(['support'], 'userSuspend')).toBe(false);
    expect(canHint(['platform_admin'], 'userSuspend')).toBe(true);
    expect(canHint(['finance_admin'], 'serviceAccountingReview')).toBe(true);
    expect(canHint(['platform_admin'], 'serviceAccountingReview')).toBe(false);
  });
});

describe('break-glass gerekçesi (ASCII başlık)', () => {
  it('Türkçe harfler ASCII karşılığına, satır sonları boşluğa çevrilir', () => {
    expect(toHeaderText('  Kullanıcı şifre sıfırlama\ntalebi #123 ')).toBe(
      'Kullanici sifre sifirlama talebi #123',
    );
    expect(toHeaderText('İĞÜŞÖÇ ığüşöç')).toBe('IGUSOC igusoc');
    expect(toHeaderText('café naïve')).toBe('cafe naive');
  });

  it('çevrilemeyen karakter gönderilmez', () => {
    expect(toHeaderText('destek 🙂 kaydı')).toBeUndefined();
    expect(toHeaderText('пример причины')).toBeUndefined();
  });

  it('şema: 10–500 karakter, kayıt no isteğe bağlı; başlıklar yalnız doluysa', () => {
    const schema = breakGlassSchema();
    expect(schema.safeParse({ reason: 'kisa', ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: 'x'.repeat(501), ticket_ref: '' }).success).toBe(false);
    expect(schema.safeParse({ reason: '', ticket_ref: '' }).success).toBe(false);
    const ok = schema.parse({ reason: 'Şikâyet #42 inceleniyor', ticket_ref: '' });
    expect(ok).toEqual({ reason: 'Sikayet #42 inceleniyor', ticket_ref: undefined });
    expect(breakGlassHeaders(ok)).toEqual({ [ACCESS_REASON_HEADER]: 'Sikayet #42 inceleniyor' });
    expect(breakGlassHeaders({ reason: 'Gerekce yeterli uzun', ticket_ref: 'DST-9' })).toEqual({
      [ACCESS_REASON_HEADER]: 'Gerekce yeterli uzun',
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
    const request = {
      request_id: '0190a000-0000-7000-8000-0000000000q1',
      action: 'suspend' as const,
      status: 'pending' as const,
      requested_by: ME,
      requested_at: '2026-10-26T08:00:00Z',
      expires_at: '2026-10-27T08:00:00Z',
      user_id: TARGET,
    };
    expect(openedRequest({ status: 202, data: { user_id: TARGET, pending_action: request } })).toBe(
      request,
    );
    expect(openedRequest({ status: 202, data: request })).toBe(request);
    expect(openedRequest({ status: 200, data: { user_id: TARGET } })).toBeUndefined();
    expect(openedRequest({ status: 204, data: undefined })).toBeUndefined();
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
