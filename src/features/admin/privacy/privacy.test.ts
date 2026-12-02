import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { fromZonedInput } from '@/features/events-manage/datetime';
import type {
  BreachDTO,
  DsrAdminDTO,
  RetentionPolicyDTO,
  TalentConfigDTO,
  TalentSignalDTO,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS, isProtectedPath } from '@/lib/routes';

import { type AdminNavTable, adminNavGroups, navHrefs } from '../nav';
import { canHint } from '../roles';
import { configBody, configDefaults, configFormSchema, reversibleRows } from '../talent/model';
import { breachClock, dsrDeadline, forwardBreachStatuses } from './deadlines';
import { dsrHint, dsrOutcome, toQueueRow } from './dsr/model';
import { joinTokens, splitTokens, tokenListField } from './forms';
import { dayRange } from './list';
import {
  DESTRUCTION_LOG_TAB,
  KVKK_NAV,
  KVKK_SETTINGS_TABS,
  TALENT_ITEM,
  TALENT_SETTINGS_TAB,
} from './nav';
import { needsPurpose, noticeSteps, publishImpact } from './notices/model';
import { approvesInRequest, parsePeriod, policyPatch, policyState } from './retention/model';

const ME = '0190a000-0000-7000-8000-0000000000a1';
const OTHER = '0190a000-0000-7000-8000-0000000000a2';
const SUBJECT = '0190a000-0000-7000-8000-0000000000a3';

const dsr = (over: Partial<DsrAdminDTO> = {}): DsrAdminDTO => ({
  dsr_id: '0190a000-0000-7000-8000-0000000000d1',
  user_id: SUBJECT,
  requester_name: 'Ada Yılmaz',
  requester_email: 'ada@example.com',
  details: 'Verilerimi istiyorum',
  type: 'access',
  channel: 'email',
  status: 'in_progress',
  received_at: '2026-10-01T09:00:00Z',
  due_at: '2026-10-31T09:00:00Z',
  days_left: 5,
  identity_verified_at: '2026-10-02T09:00:00Z',
  export_available: false,
  response_summary: 'Taslak',
  created_at: '2026-10-01T09:00:00Z',
  updated_at: '2026-10-02T09:00:00Z',
  ...over,
});

/** Rolün gördüğü öğe ve sekme anahtarları: KVKK grubu, talent öğesi ve Ayarlar/Denetim'deki KVKK sekmeleri. */
function seen(roles: string[]) {
  const table: AdminNavTable = {
    groups: [KVKK_NAV, { key: 'people', items: [TALENT_ITEM] }],
    footer: [
      { key: 'audit', icon: 'scroll', tabs: [DESTRUCTION_LOG_TAB] },
      { key: 'settings', icon: 'settings', tabs: [...KVKK_SETTINGS_TABS, TALENT_SETTINGS_TAB] },
    ],
  };
  const nav = adminNavGroups(roles, table);
  return [...nav.groups.flatMap((g) => g.items), ...nav.footer].flatMap((i) =>
    i.tabs.length > 0 ? i.tabs.map((t) => t.key) : [i.key],
  );
}

describe('KVKK gezinmesi (ipucu, 03 §5.5/§5.12/§5.22; 07 §3.4)', () => {
  it('DPO bütün KVKK parçalarını görür, talent görmez', () => {
    expect(KVKK_NAV.items.map((i) => i.key)).toEqual(['dataRequests', 'breaches', 'notices']);
    expect(seen(['dpo'])).toEqual([
      'dataRequests',
      'breaches',
      'notices',
      'destructionLogs',
      'consentPurposes',
      'retentionPolicies',
      'subprocessors',
    ]);
  });

  it('platform yöneticisi yalnız okuduklarını ve ihlalleri görür; talent asla', () => {
    expect(seen(['platform_admin'])).toEqual([
      'dataRequests',
      'breaches',
      'destructionLogs',
      'retentionPolicies',
      'subprocessors',
    ]);
    expect(canHint(['platform_admin'], 'dsrManage')).toBe(false);
    expect(canHint(['platform_admin'], 'dsrApprove')).toBe(true);
    expect(canHint(['platform_admin'], 'talentAudit')).toBe(false);
  });

  it('talent denetçisi yalnız talent sayfalarını görür; yollar korumalı ve kimlik taşımaz', () => {
    expect(seen(['talent_auditor'])).toEqual([
      'talentDistribution',
      'talentSubject',
      'talentConfig',
    ]);
    const hrefs = [
      ...KVKK_NAV.items.flatMap(navHrefs),
      ...navHrefs(TALENT_ITEM),
      ...KVKK_SETTINGS_TABS.map((t) => t.href),
      DESTRUCTION_LOG_TAB.href,
      TALENT_SETTINGS_TAB.href,
    ];
    for (const href of hrefs) expect(isProtectedPath(href)).toBe(true);
    expect(ADMIN_PATHS.dataRequest(SUBJECT)).toBe(`/admin/kvkk/basvurular/${SUBJECT}`);
    expect(ADMIN_PATHS.talentSubject).toBe('/admin/talent/kisi-raporu');
  });
});

describe('yasal süre göstergeleri (değerler Go’nun)', () => {
  it('başvuru: Go’nun kalan günü; son 7 gün uyarı, ≤ 0 gecikmiş, kapalı başvuruda süre yok', () => {
    expect(dsrDeadline(dsr({ days_left: 20 }))).toEqual({ state: 'running', daysLeft: 20 });
    expect(dsrDeadline(dsr({ days_left: 7 }))).toEqual({ state: 'warning', daysLeft: 7 });
    expect(dsrDeadline(dsr({ days_left: 0 }))).toEqual({ state: 'overdue', daysLeft: 0 });
    expect(dsrDeadline(dsr({ days_left: -3, status: 'awaiting_second_approval' }))).toEqual({
      state: 'overdue',
      daysLeft: -3,
    });
    expect(dsrDeadline(dsr({ days_left: -3, status: 'completed' }))).toEqual({ state: 'closed' });
  });

  it('ihlal: iki bildirim saati de Go’nun alanlarından (BE-129); istemci saati yok', () => {
    const base: Pick<
      BreachDTO,
      | 'authority_hours_left'
      | 'authority_notified_at'
      | 'controller_hours_left'
      | 'controller_notified_at'
    > = { authority_hours_left: 50, controller_hours_left: 2 };
    expect(breachClock(base)).toEqual({
      authority: { state: 'running', hoursLeft: 50 },
      controller: { state: 'urgent', hoursLeft: 2 },
    });
    expect(breachClock({ ...base, controller_hours_left: 7 }).controller).toEqual({
      state: 'running',
      hoursLeft: 7,
    });
    expect(breachClock({ ...base, authority_hours_left: 6 }).authority).toEqual({
      state: 'urgent',
      hoursLeft: 6,
    });
    expect(breachClock({ authority_hours_left: -2, controller_hours_left: -26 })).toEqual({
      authority: { state: 'overdue', hoursLeft: -2 },
      controller: { state: 'overdue', hoursLeft: -26 },
    });
    expect(
      breachClock({
        authority_notified_at: '2026-10-27T10:00:00Z',
        controller_notified_at: '2026-10-26T08:00:00Z',
      }),
    ).toEqual({
      authority: { state: 'notified', at: '2026-10-27T10:00:00Z' },
      controller: { state: 'notified', at: '2026-10-26T08:00:00Z' },
    });
    // Kapanmış kayıtta Go saat vermez: bildirim yapılmadıysa "bildirilmeden kapandı".
    expect(breachClock({})).toEqual({
      authority: { state: 'closedUnnotified' },
      controller: { state: 'closedUnnotified' },
    });
  });

  it('ihlal durumu yalnız ileri; kapanış formda yok (ayrı adım)', () => {
    expect(forwardBreachStatuses('open')).toEqual(['open', 'contained', 'notified']);
    expect(forwardBreachStatuses('notified')).toEqual(['notified']);
  });
});

describe('başvuru kuyruğu ve işlemler (gösterim)', () => {
  it('kuyruk satırı kişi bilgisi taşımaz', () => {
    const row = toQueueRow(dsr({ assigned_to: ME }));
    expect(row).toEqual({
      dsr_id: dsr().dsr_id,
      type: 'access',
      channel: 'email',
      status: 'in_progress',
      received_at: '2026-10-01T09:00:00Z',
      due_at: '2026-10-31T09:00:00Z',
      days_left: 5,
      hasAccount: true,
      assignedTo: ME,
    });
    expect(JSON.stringify(row)).not.toMatch(/Ada|ada@example|Verilerimi|Taslak/);
    expect(toQueueRow(dsr({ user_id: undefined })).hasAccount).toBe(false);
  });

  it('DPO: kimlik doğrulanmışsa tamamla; doğrulanmamışsa açıklama', () => {
    expect(dsrHint(dsr(), ME, ['dpo'])).toEqual({
      steps: ['update', 'complete', 'reject'],
      blockers: [],
      own: false,
      download: false,
    });
    expect(dsrHint(dsr({ identity_verified_at: undefined }), ME, ['dpo'])).toMatchObject({
      steps: ['update', 'reject'],
      blockers: ['identity'],
    });
  });

  it('profil raporu dört göz: ilk onaycı ikinci onayı veremez; pad yalnız ikinci onay', () => {
    const profiling = dsr({ type: 'profiling_access' });
    expect(dsrHint(profiling, ME, ['dpo'])).toMatchObject({
      steps: ['update', 'approveFirst', 'reject'],
      blockers: ['secondApproval'],
    });
    const awaiting = dsr({
      type: 'profiling_access',
      status: 'awaiting_second_approval',
      first_approver: ME,
    });
    expect(dsrHint(awaiting, ME, ['dpo'])).toMatchObject({
      steps: ['reject'],
      blockers: ['ownFirstApproval'],
    });
    expect(dsrHint(awaiting, OTHER, ['platform_admin'])).toEqual({
      steps: ['approveSecond'],
      blockers: [],
      own: false,
      download: false,
    });
    const approved = dsr({
      type: 'profiling_access',
      first_approver: OTHER,
      second_approver: ME,
    });
    expect(dsrHint(approved, ME, ['dpo']).steps).toContain('complete');
  });

  it('kendi başvurusu: hiçbir işlem; dışa aktarma yalnız DPO', () => {
    expect(dsrHint(dsr({ user_id: ME }), ME, ['dpo'])).toEqual({
      steps: [],
      blockers: [],
      own: true,
      download: false,
    });
    const done = dsr({ status: 'completed', export_available: true });
    expect(dsrHint(done, ME, ['dpo'])).toMatchObject({ steps: [], download: true });
    expect(dsrHint(done, ME, ['platform_admin']).download).toBe(false);
  });

  it('tamamlamanın sonucu (uyarı metni)', () => {
    expect(dsrOutcome({ type: 'erasure', user_id: SUBJECT })).toBe('erasure');
    expect(dsrOutcome({ type: 'export', user_id: SUBJECT })).toBe('export');
    expect(dsrOutcome({ type: 'profiling_access', user_id: SUBJECT })).toBe('export');
    expect(dsrOutcome({ type: 'erasure', user_id: undefined })).toBe('noAccount');
    expect(dsrOutcome({ type: 'objection', user_id: undefined })).toBe('answer');
  });
});

describe('metin sürümleri', () => {
  it('taslak yayımlanır, yayımdaki emekli edilir; emekli değişmez', () => {
    expect(noticeSteps({ status: 'draft' })).toEqual(['publish']);
    expect(noticeSteps({ status: 'published' })).toEqual(['retire']);
    expect(noticeSteps({ status: 'retired' })).toEqual([]);
  });

  it('kullanım koşulları yayını ayrı uyarı ister (BE-124); rıza metni amaç ister', () => {
    expect(publishImpact({ kind: 'terms_of_use' })).toBe('terms');
    expect(publishImpact({ kind: 'consent_text' })).toBe('consent');
    expect(publishImpact({ kind: 'privacy_notice' })).toBe('notice');
    expect(needsPurpose('consent_text')).toBe(true);
    expect(needsPurpose('cookie_notice')).toBe(false);
  });
});

describe('saklama politikaları', () => {
  const policy: Pick<RetentionPolicyDTO, 'enabled' | 'sweeper_registered' | 'legal_approved'> = {
    enabled: true,
    sweeper_registered: true,
    legal_approved: false,
  };

  it('durum: hukuk onayı yoksa yalnız deneme', () => {
    expect(policyState(policy)).toBe('dryRun');
    expect(policyState({ ...policy, legal_approved: true })).toBe('live');
    expect(policyState({ ...policy, enabled: false, legal_approved: true })).toBe('disabled');
    expect(policyState({ ...policy, sweeper_registered: false })).toBe('noSweeper');
  });

  it('ISO 8601 süre', () => {
    expect(parsePeriod('P3Y')).toEqual({ years: 3, months: 0, days: 0, hours: 0 });
    expect(parsePeriod('P1Y6M')).toEqual({ years: 1, months: 6, days: 0, hours: 0 });
    expect(parsePeriod('PT24H')).toEqual({ years: 0, months: 0, days: 0, hours: 24 });
    expect(parsePeriod('P0D')).toEqual({ years: 0, months: 0, days: 0, hours: 0 });
    expect(parsePeriod('P')).toBeUndefined();
    expect(parsePeriod('3 years')).toBeUndefined();
  });

  it('gövde: yalnız değişenler; süre değişip onay işaretli kalırsa referansla yeniden onay', () => {
    const values = {
      period: 'P2Y',
      method: 'hard_delete' as const,
      enabled: true,
      legal_approved: true,
      approved_ref: 'HK-2026-14',
    };
    expect(approvesInRequest(values, { period: true })).toBe(true);
    expect(policyPatch(values, { period: true })).toEqual({
      period: 'P2Y',
      legal_approved: true,
      approved_ref: 'HK-2026-14',
    });
    expect(policyPatch(values, { enabled: true })).toEqual({ enabled: true });
    expect(policyPatch({ ...values, legal_approved: false }, { legal_approved: true })).toEqual({
      legal_approved: false,
    });
    expect(policyPatch(values, { approved_ref: true })).toEqual({ approved_ref: 'HK-2026-14' });
  });
});

describe('form yardımcıları', () => {
  it('veri kategorileri: virgülle ayrılır, kırpılır, teklenir; sözleşme kuralı uygulanır', () => {
    expect(splitTokens(' identity, contact ,,identity\nhealth ')).toEqual([
      'identity',
      'contact',
      'health',
    ]);
    expect(joinTokens(['identity', 'contact'])).toBe('identity, contact');
    const field = tokenListField(z.array(z.string()).min(1));
    expect(field.safeParse('').success).toBe(false);
    expect(field.parse('contact')).toEqual(['contact']);
  });

  it('gün aralığı: Türkiye günü, bitiş dahil; biçim dışı yok sayılır', () => {
    const toInstant = (local: string) => fromZonedInput(local, 'Europe/Istanbul');
    expect(
      dayRange({ baslangic: '2026-10-01', bitis: '2026-10-25' }, 'baslangic', 'bitis', toInstant),
    ).toEqual({
      fromDay: '2026-10-01',
      from: '2026-09-30T21:00:00.000Z',
      toDay: '2026-10-25',
      to: '2026-10-25T21:00:00.000Z',
    });
    expect(
      dayRange({ baslangic: '2026-02-31', bitis: 'dün' }, 'baslangic', 'bitis', toInstant),
    ).toEqual({});
  });
});

describe('talent denetçisi', () => {
  const signal = (id: string, over: Partial<TalentSignalDTO> = {}): TalentSignalDTO => ({
    point_event_id: id,
    signal_code: 'event_checkin',
    points_cp: 100,
    raw_points_cp: 100,
    capped: false,
    reason_code: 'checkin',
    occurred_at: '2026-10-01T10:00:00Z',
    source_ref: { type: 'checkin', id },
    config_version_id: '0190a000-0000-7000-8000-0000000000c1',
    ...over,
  });

  it('ters kaydı olan ve ters kayıt satırı yeniden ters çevrilmez', () => {
    const rows = [signal('a'), signal('b'), signal('r', { reversal_of: 'b', points_cp: -100 })];
    expect([...reversibleRows(rows)]).toEqual(['a']);
  });

  const config = {
    active_version: {
      config_version_id: '0190a000-0000-7000-8000-0000000000c1',
      effective_from: '2026-10-01T00:00:00Z',
      created_by: OTHER,
      created_at: '2026-10-01T00:00:00Z',
      params: {
        shrink_k: 20,
        cohort_min: 30,
        lookback_days: 365,
        category_caps_cp: {
          participation: 5000,
          intent: 2000,
          profile: 1000,
          community: 3000,
          engagement: 1000,
        },
        bands: [
          { band: 1, min_pct_bp: 6000, mult_bp: 10300 },
          { band: 2, min_pct_bp: 8000, mult_bp: 10800 },
        ],
      },
    },
    signal_defs: [
      {
        code: 'event_checkin',
        category: 'participation',
        base_points_cp: 300,
        daily_cap_cp: null,
        weekly_cap_cp: 1200,
        half_life_days: 180,
        enabled: true,
        excluded_when_sensitive: true,
      },
      {
        code: 'post_like',
        category: 'engagement',
        base_points_cp: 10,
        daily_cap_cp: 50,
        weekly_cap_cp: null,
        half_life_days: null,
        enabled: true,
        excluded_when_sensitive: false,
      },
    ],
  } satisfies TalentConfigDTO;

  it('yeni sürüm: parametreler tam, bantlar sırayla, yalnız değişen sinyal bütün olarak', () => {
    const defaults = configDefaults(config);
    expect(defaults.bands).toEqual([
      { min_pct_bp: '6000', mult_bp: '10300' },
      { min_pct_bp: '8000', mult_bp: '10800' },
      { min_pct_bp: '', mult_bp: '' },
    ]);
    const values = configFormSchema.parse({
      ...defaults,
      signals: {
        ...defaults.signals,
        post_like: { ...defaults.signals.post_like!, daily_cap_cp: '', enabled: false },
      },
      notes: 'Begeni tavani kaldirildi',
    });
    expect(configBody(values, ['post_like'])).toEqual({
      params: {
        shrink_k: 20,
        cohort_min: 30,
        lookback_days: 365,
        category_caps_cp: {
          participation: 5000,
          intent: 2000,
          profile: 1000,
          community: 3000,
          engagement: 1000,
        },
        bands: [
          { band: 1, min_pct_bp: 6000, mult_bp: 10300 },
          { band: 2, min_pct_bp: 8000, mult_bp: 10800 },
        ],
      },
      signal_defs: [{ code: 'post_like', base_points_cp: 10, enabled: false }],
      notes: 'Begeni tavani kaldirildi',
    });
  });

  it('ilk sürümden önce parametreler boş; zorunlular boş geçmez', () => {
    const defaults = configDefaults({ ...config, active_version: null as never });
    expect(defaults.shrink_k).toBe('');
    expect(configFormSchema.safeParse(defaults).success).toBe(false);
  });
});
