import { faker } from '@faker-js/faker';
import { http, HttpResponse, type HttpResponseResolver } from 'msw';

import { addDays, dayKey } from '@/components/koro/dates';
import { dayNumber, dayString, todayIn } from '@/features/audit/filters';
import { foldName } from '@/features/members/search';
import { getAdminQueryAuditEventsMockHandler } from '@/lib/api/generated/endpoints/audit/audit.msw';
import {
  getAdminListClubClaimsMockHandler,
  getGetClubMockHandler,
  getGetClubResponseMock,
  getGetUniversityMockHandler,
  getListClubsMockHandler,
  getListDepartmentsMockHandler,
  getListUniversitiesMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import {
  getGetEventFormMockHandler,
  getGetEventMockHandler,
  getGetEventResponseMock,
  getGetMyTicketMockHandler,
  getListEventsMockHandler,
  getListEventRegistrationsResponseMock,
  getListMyRegistrationsMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import { getSearchDiscoveryMockHandler } from '@/lib/api/generated/endpoints/discovery/discovery.msw';
import { getQuoteOrderMockHandler } from '@/lib/api/generated/endpoints/orders/orders.msw';
import {
  getGetMeMockHandler,
  getAdminGetUserResponseMock,
  getGetMeResponseMock,
  getListMySessionsMockHandler,
  getVerifyPasswordResetSmsCodeMockHandler,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import {
  getAdminGetReportMockHandler,
  getAdminListReportsMockHandler,
  getGetFeedMockHandler,
  getGetFeedResponseMock,
  getGetPostResponseMock,
} from '@/lib/api/generated/endpoints/feed/feed.msw';
import {
  getAdminGetIngestSummaryMockHandler,
  getAdminListIngestSourcesMockHandler,
  getAdminListIngestSourcesResponseMock,
  getAdminListSocialOptOutsMockHandler,
} from '@/lib/api/generated/endpoints/ingest/ingest.msw';
import { getAdminGetProductMetricsMockHandler } from '@/lib/api/generated/endpoints/kvkk/kvkk.msw';
import {
  getGetMyNotificationPreferencesMockHandler,
  getGetMyWebPushConfigMockHandler,
  getListMyNotificationsMockHandler,
  getListMyNotificationsResponseMock,
} from '@/lib/api/generated/endpoints/notify/notify.msw';
import {
  getGetMyPrivacyMockHandler,
  getGetMyStudentProfileMockHandler,
  getGetMyStudentProfileResponseMock,
} from '@/lib/api/generated/endpoints/students/students.msw';
import { getListMyRecommendationsMockHandler } from '@/lib/api/generated/endpoints/recommend/recommend.msw';
import {
  getGetAdminQueuesMockHandler,
  getGetAdminStatsMockHandler,
  getGetClubRegistrationTrendMockHandler,
  getGetClubStatsMockHandler,
  getGetCompanyStatsMockHandler,
  getGetOrgHomeSummaryMockHandler,
  getGetOrgHomeSummaryResponseMock,
  getGetUniversityStatsMockHandler,
} from '@/lib/api/generated/endpoints/stats/stats.msw';
import {
  getAdminGetReportedMessagesMockHandler,
  getGetMyContactRequestMockHandler,
  getGetMyContactRequestResponseMock,
  getGetMyConversationMockHandler,
  getGetOrgConversationMockHandler,
  getListMyContactRequestsMockHandler,
  getListMyConversationMessagesMockHandler,
  getListMyConversationsMockHandler,
  getListOrgConversationMessagesMockHandler,
  getListOrgConversationsMockHandler,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import type {
  AdminClubClaimDTO,
  AdminOrgDTO,
  AdminReportDTO,
  ConversationDTO,
  DiscoveryProfileList,
  EventFormDTO,
  ImportedEventDTO,
  IngestSourceDTO,
  InstagramConnectionDTO,
  LegalPartyList,
  MemberDTO,
  MessageDTO,
  MyConsentsDTO,
  MyEduVerificationDTO,
  NoticeDTO,
  OrderDTO,
  OrderQuoteDTO,
  OrgPublicDTO,
  QueryOrgMembersInputBody,
  ReportedMessagesDTO,
  RegistrationSelfDTO,
  RegistrationStatusCountsDTO,
  TicketDTO,
} from '@/lib/api/generated/model';
import {
  getGetOrgLegalPartyMockHandler,
  getGetOrgLegalPartyResponseMock,
} from '@/lib/api/generated/endpoints/parties/parties.msw';
import {
  getGetOrgBySlugMockHandler,
  getGetOrgMockHandler,
  getGetOrgResponseMock,
  getListCompaniesMockHandler,
  getListCompanySectorsMockHandler,
  getPreviewOrgInvitationMockHandler,
  getSearchOrgsMockHandler,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';

import { E2E_NOW } from './clock';
import { dispatchHandlers } from './dispatches';
import {
  inquiriesNeedMfa,
  inquiriesOpenIn,
  INQUIRY_REPORT,
  inquiryHandlers,
  inquiryStatusHandler,
} from './inquiries';
import { pipelineHandlers, SEED_EVENT } from './pipeline';

/**
 * Uçtan uca testlerin sabit verisi (WEB-048c): kritik sayfaların açılması için gereken kimlikler ve yanıtlar. Geri
 * kalan uçlar sözleşmeden üretilmiş örnek yanıtı (tohumlu faker) alır. Kişisel veri değil, uydurma.
 */
export const CLUB_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c01';
export const COMPANY_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c02';
export const UNIVERSITY_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c03';
export const EVENT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c04';
export const REGISTRATION_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c05';
export const CONVERSATION_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c06';
export const CONTACT_REQUEST_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c07';
export const MESSAGE_REPORT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c08';
export const ORG_REPORT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c10';
export const POST_REPORT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c14';
/** Oturumdaki kişinin taraf olduğu şikâyet (BE-183): Go okumayı 403 `forbidden` ile reddeder. */
export const INTERESTED_REPORT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c78';
/**
 * Yeni vergi kimliği karar bekleyen şirket (BE-206, WEB-091): oturumdaki platform yöneticisi üyesi değil (taraf değil);
 * `getOrg` ETag'iyle, yönetimin süzgeçli listesinde tek satır.
 */
export const TAX_REVIEW_COMPANY_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c16';
export const TAX_REVIEW_COMPANY_NAME = 'Örnek Lojistik Ltd. Şti.';
export const TAX_REVIEW_ETAG = '"vergi-1"';
/**
 * Otomatik toplanan etkinlik (BE-210, WEB-092): üniversite sayfasının "resmî sayfalardan toplanan etkinlikler"
 * bölümünde tek kart (kaldırma isteği akışı) ve kulüp panelinin etkinlik önerilerinde tek öneri (taslağa çevir).
 */
export const IMPORTED_EVENT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c20';
export const IMPORTED_EVENT_TITLE = 'Robotik Atölyesi: Arduino ile ilk adım';
export const IMPORTED_SOURCE_HOST = 'kulupler.ornek.edu.tr';
/** Yalnız üyelere açık etkinlik (WEB-059): oturumlu etkinlik görünümü (`/etkinliklerim/etkinlik/…`) için. */
export const MEMBERS_EVENT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0b';
/** Sabit verisi olmayan kayıtların yol kimliği (WEB-059): yanıt sözleşmeden üretilir. */
export const RECORD_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0c';
/** Keşif takma adı biçimi (`a-z2-7`, 16 karakter; `discovery/anon-id.ts`). */
export const ANON_PROFILE_ID = 'kesifprofilianon';
export const CLUB_SLUG = 'e2e-kulup';
export const EVENT_SLUG = 'bahar-kariyer-gunu';
export const MEMBERS_EVENT_SLUG = 'uye-bulusmasi';
export const COMPANY_SLUG = 'ornek-teknoloji';
/**
 * Sahiplenilmemiş kulüp (WEB-118): tasarım karşılaştırma görüntüsü `kulup-sky-lab` (sahiplenme çağrılı kulüp sayfası).
 * Yalnız `e2e-shots/` kullanır; rota envanteri sabit kulübü (`CLUB_SLUG`) açar.
 */
export const UNCLAIMED_CLUB_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e01';
export const UNCLAIMED_CLUB_SLUG = 'e2e-sahipsiz-kulup';

const NOW = '2026-11-02T10:00:00Z';

// Sabit yanıtların belirtilmeyen alanları da her koşuda aynı olsun.
faker.seed(20261102);
// Üretilen "geçmiş" ve "gelecek" tarihler takımın saatine göre (WEB-216).
faker.setDefaultRefDate(E2E_NOW);

/** Platform rolsüz okurun oturum değeri (WEB-065; `e2e/test.ts` `PLAIN_SESSION`). */
const PLAIN_SESSION_VALUE = 'e2e-rolsuz';
export const DPO_SESSION_VALUE = 'e2e-dpo';

/** Yalnız bu oturumu açık okur (WEB-208): "diğer oturumların hepsini kapat" düğmesi yok. */
export const SINGLE_SESSION_VALUE = 'e2e-tek-oturum';

/** Yönetimdeki hesap özetinin ikinci adımları (WEB-221): kimlik, uygulama ve SMS adımının dört hâlinden birini seçer. */
export const ADMIN_USER_STEPS = {
  '0192f0a4-22a0-7000-8000-000000000001': { mfa_enabled: true, sms_mfa_enabled: false },
  '0192f0a4-22a0-7000-8000-000000000002': { mfa_enabled: false, sms_mfa_enabled: true },
  '0192f0a4-22a0-7000-8000-000000000003': { mfa_enabled: true, sms_mfa_enabled: true },
  '0192f0a4-22a0-7000-8000-000000000004': { mfa_enabled: false, sms_mfa_enabled: false },
} as const;

const session = (n: number, current: boolean, device_label: string) => ({
  session_id: `0192f0a4-5e55-7000-8000-00000000000${n}`,
  client_kind: n === 3 ? ('mobile' as const) : ('web' as const),
  current,
  device_label,
  created_at: NOW,
  last_seen_at: NOW,
});
export const MY_SESSIONS = [
  session(1, true, 'Chrome, macOS'),
  session(2, false, 'Firefox, Windows'),
  session(3, false, 'Koro, Android'),
];

const ME = getGetMeResponseMock({
  user_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c09',
  first_name: 'Deniz',
  last_name: 'Yılmaz',
  email: 'deniz@ornek.edu.tr',
  email_verified_at: NOW,
  is_minor: false,
  // WEB-088 (BE-202): doğum tarihi kayıtlı, istem yok (faker rastgele bırakmasın).
  birth_date: '2004-05-17',
  birth_date_required: false,
  // WEB-150 (BE-269): kayıt bilgileri onaylı, istem yok.
  signup_details_unconfirmed: false,
  locale: 'tr-TR',
  mfa_enabled: true,
  // Platform yöneticisi: rolü doğrulama uygulamasını zorunlu kılar (WEB-228); rolsüz okurda `false`.
  mfa_required_by_role: true,
  signup_persona: 'student',
  capabilities: [],
  memberships: [
    { org_id: CLUB_ID, org_kind: 'club', role: 'club_admin' },
    { org_id: COMPANY_ID, org_kind: 'company', role: 'company_owner' },
  ],
  platform_roles: ['platform_admin'],
  student: { status: 'verified', university_id: UNIVERSITY_ID },
  terms: { acceptance_required: false, accepted_at: NOW, current_version: '1' },
  // SMS (WEB-063): güvenlik ayarlarında telefon bölümü ve SMS ikinci adımı görünsün.
  sms_available: true,
  phone: {
    number_hint: '***67',
    verified_at: NOW,
    sms_mfa_enabled: false,
    sms_reset_allowed: false,
    sms_reset_enabled: false,
  },
});

type OrgKind = 'club' | 'company' | 'university';
const ORGS: Record<string, { kind: OrgKind; name: string; slug: string }> = {
  [CLUB_ID]: { kind: 'club', name: 'Robotik Kulübü', slug: CLUB_SLUG },
  [COMPANY_ID]: { kind: 'company', name: 'Örnek Teknoloji A.Ş.', slug: COMPANY_SLUG },
  [UNIVERSITY_ID]: { kind: 'university', name: 'Örnek Üniversitesi', slug: 'ornek-universitesi' },
  [UNCLAIMED_CLUB_ID]: { kind: 'club', name: 'Sahipsiz Kulüp', slug: UNCLAIMED_CLUB_SLUG },
};

/**
 * Sabit kuruluşların türü (WEB-059, `mock-api.ts`): org yolundaki kaydın üretilmiş yanıtı bu kuruluşa ait kılınır
 * (panelin "başka org'un kaydı → 404" tutarlılık denetimi taklitte de geçsin).
 */
export const FIXTURE_ORG_KINDS: Readonly<Record<string, OrgKind>> = Object.fromEntries(
  Object.entries(ORGS).map(([id, o]) => [id, o.kind]),
);

function org(orgId: string) {
  const known = ORGS[orgId] ?? { kind: 'club' as const, name: 'Kuruluş', slug: 'kurulus' };
  return getGetOrgResponseMock({
    org_id: orgId,
    kind: known.kind,
    name: known.name,
    slug: known.slug,
    status: 'active',
    verified: true,
    description: 'Uçtan uca test için örnek kuruluş açıklaması.',
    city: 'İstanbul',
    website_url: undefined,
    logo_public_url: undefined,
    logo_url: undefined,
  });
}

/** Yönetimdeki inceleme kuyruğunda tek, henüz onaylanmamış başvuru. */
export const PENDING_COMPANY_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e50';
export const PENDING_COMPANY_NAME = 'Örnek Mühendislik A.Ş.';
const PENDING_COMPANY = {
  org_id: PENDING_COMPANY_ID,
  kind: 'company',
  name: PENDING_COMPANY_NAME,
  slug: 'ornek-muhendislik',
  status: 'pending_review',
  verified: false,
  city: 'İstanbul',
  company: { domain_verified: true, tax_id_valid: true, tax_id_kind: 'vkn' },
} as const;
const PENDING_COMPANY_ROW: AdminOrgDTO = { ...PENDING_COMPANY, created_at: NOW };
const PENDING_COMPANY_DETAIL: OrgPublicDTO = {
  ...PENDING_COMPANY,
  follower_count: null,
  company: {
    ...PENDING_COMPANY.company,
    tax_no: '1234567890',
    tax_office: 'Kadıköy',
    email_domain: 'ornek.example',
  },
};

const TAX_REVIEW_REQUESTED_AT = '2026-11-10T09:30:00Z';
// Düz nesne (faker yok): sabit verinin tohumlu sırası değişmesin.
const TAX_REVIEW_COMPANY: OrgPublicDTO = {
  org_id: TAX_REVIEW_COMPANY_ID,
  kind: 'company',
  name: TAX_REVIEW_COMPANY_NAME,
  slug: 'ornek-lojistik',
  status: 'active',
  verified: true,
  follower_count: null,
  description: 'Vergi kimliği incelemesi için örnek şirket.',
  city: 'İzmir',
  company: {
    domain_verified: true,
    tax_id_valid: true,
    tax_id_kind: 'vkn',
    tax_no: '1234567890',
    tax_office: 'Konak',
    email_domain: 'ornek-lojistik.com.tr',
    tax_id_review_requested_at: TAX_REVIEW_REQUESTED_AT,
  },
};
const TAX_REVIEW_ROW: AdminOrgDTO = {
  org_id: TAX_REVIEW_COMPANY_ID,
  kind: 'company',
  name: TAX_REVIEW_COMPANY_NAME,
  slug: 'ornek-lojistik',
  status: 'active',
  verified: true,
  city: 'İzmir',
  created_at: '2026-09-01T09:00:00Z',
  company: {
    domain_verified: true,
    tax_id_valid: true,
    tax_id_kind: 'vkn',
    tax_id_review_requested_at: TAX_REVIEW_REQUESTED_AT,
  },
};

// Gün listesi her koşuda iki ayrı güne yayılsın. Bugünkü etkinlik gün sonuna kadar sürer.
const EVENT_TODAY = dayKey(Date.parse(E2E_NOW), 'Europe/Istanbul');
const EVENT_TOMORROW = addDays(EVENT_TODAY, 1);
const EVENT = getGetEventResponseMock({
  event_id: EVENT_ID,
  slug: EVENT_SLUG,
  title: 'Bahar Kariyer Günü',
  summary: 'Şirketlerle tanışma ve kısa sunumlar.',
  visibility: 'public',
  status: 'published',
  format: 'in_person',
  starts_at: `${EVENT_TODAY}T09:00:00Z`,
  ends_at: `${EVENT_TODAY}T21:00:00Z`,
  display_timezone: 'Europe/Istanbul',
  location_name: 'Kongre Merkezi',
  address: undefined,
  city: 'İstanbul',
  category: 'career',
  description_json: undefined,
  // "Kayıt ol" düğmesinin girdileri (`registrationCta`: durum, kayıt gerekliliği, kontenjan, onaylı sayı, bekleme
  // listesi) ve kayıt ayarları sabit: rastgele kalırsa sözleşmeye eklenen her alan faker dizisini kaydırıp etkinliği
  // "dolu" yapabilir. Kayıt penceresi tarihe bağlı değil: geçmişte açıldı, kapanışı yok.
  requires_registration: true,
  registration_mode: 'auto',
  registration_opens_at: '2026-01-01T09:00:00Z',
  registration_closes_at: undefined,
  capacity: 200,
  confirmed_count: 42,
  waitlist_enabled: false,
  cancel_deadline_at: undefined,
  cancel_reason: undefined,
  cancelled_at: undefined,
  checkin_enabled: true,
  cover_public_url: undefined,
  cover_url: undefined,
  online_url: undefined,
  org: { org_id: CLUB_ID, kind: 'club', slug: CLUB_SLUG, name: ORGS[CLUB_ID]!.name },
  // Okurun kaydı yok (WEB-059): "Kayıt ol" düğmesi ve kayıt formu denetlenir (klavye akışı dahil).
  my_registration: undefined,
});

/** Yalnız üyelere açık etkinlik: public sayfası yok, oturumlu görünümde kayıt eylemiyle (WEB-059). */
const MEMBERS_EVENT = {
  ...EVENT,
  event_id: MEMBERS_EVENT_ID,
  slug: MEMBERS_EVENT_SLUG,
  title: 'Kulüp üyeleri buluşması',
  visibility: 'members' as const,
};

/**
 * Etkinlik kayıt formu (WEB-059): zorunlu uzun metin, tek seçim ve rıza alanı; klavye akışı bu sırayı izler. Rastgele
 * şema alan çizmeyebilir (zorunlu alan desteklenmezse form kilitlenir), bu yüzden sabit.
 */
const EVENT_FORM = {
  form_version_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d10',
  version_no: 1,
  schema: {
    schema_version: 1,
    fields: [
      {
        key: 'motivation',
        type: 'long_text',
        required: true,
        label: { tr: 'Neden katılmak istiyorsun?' },
        purpose: { tr: 'Başvuruları değerlendirmek için' },
      },
      {
        key: 'tshirt',
        type: 'single_select',
        required: false,
        label: { tr: 'Tişört bedeni' },
        options: [
          { value: 's', label: { tr: 'S' } },
          { value: 'm', label: { tr: 'M' } },
        ],
      },
      { key: 'share', type: 'consent', required: false, consent_purpose: 'event_sponsor_share' },
    ],
  },
  answers_schema: {
    type: 'object',
    properties: {
      motivation: { type: 'string', maxLength: 800 },
      tshirt: { type: 'string', enum: ['s', 'm'] },
      share: { type: 'boolean' },
    },
    required: ['motivation'],
  },
  consent_notices: [
    {
      notice_version_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d11',
      kind: 'consent_text',
      purpose_code: 'event_sponsor_share',
      title: 'Sponsorla paylaşım açık rıza metni',
      body_md: 'Ad, soyad ve e-posta adresin etkinlik sponsoruyla paylaşılır.',
      body_sha256: 'c'.repeat(64),
      locale: 'tr-TR',
    },
  ],
} as unknown as EventFormDTO;

/** Ana sayfa ve listeler (WEB-050): yaklaşan public etkinlik + kulüp kartı sabit (kart alanları rastgele kalmasın). */
const NEXT_EVENT = {
  ...EVENT,
  event_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c97',
  slug: 'bilim-soylesisi',
  title: 'Bilim Söyleşisi',
  starts_at: `${EVENT_TOMORROW}T09:00:00Z`,
  ends_at: `${EVENT_TOMORROW}T15:00:00Z`,
};
/** Kulübün sıradaki etkinliği (WEB-202): 9 gün sonra, kayıtları gün gün artıyor. */
const CLUB_NEXT_EVENT = {
  ...EVENT,
  event_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e8a09',
  slug: 'acik-kaynak-katki-gunu',
  title: 'Açık Kaynak Katkı Günü',
  starts_at: `${addDays(EVENT_TODAY, 9)}T15:00:00Z`,
  ends_at: `${addDays(EVENT_TODAY, 9)}T18:00:00Z`,
  capacity: 80,
};
/** Ajanda bitiş gününü de içerir. Sonraki pencere yoklaması önceki kartları geri almamalı. */
function eventCards(request: Request) {
  const query = new URL(request.url).searchParams;
  const from = query.get('starts_from');
  const to = query.get('starts_to');
  const items = [EVENT, NEXT_EVENT].filter((event) => {
    const day = dayKey(event.starts_at, event.display_timezone);
    return (!from || day >= from) && (!to || day <= to);
  });
  return byListQuery({ items, next_cursor: undefined }, request);
}

/** Süzgeçli liste testleri (WEB-069): bu aramalar boş sonuç ve sonraki sayfa verir. */
export const NO_RESULT_QUERY = 'sonucsuz';
export const PAGED_QUERY = 'sayfali';
export const NEXT_CURSOR = 'e2e-sonraki';
function byListQuery<T extends { items: unknown[] }>(cards: T, request: Request) {
  const q = new URL(request.url).searchParams.get('q');
  if (q === NO_RESULT_QUERY) return { ...cards, items: [], next_cursor: undefined };
  return q === PAGED_QUERY ? { ...cards, next_cursor: NEXT_CURSOR } : cards;
}
const COMPANY_CARDS = {
  items: [
    {
      org_id: COMPANY_ID,
      kind: 'company' as const,
      name: ORGS[COMPANY_ID]!.name,
      slug: COMPANY_SLUG,
      verified: true,
    },
  ],
  next_cursor: undefined,
};
/** Sektör kataloğunun kesiti (BE-243; Go'da 39 sektör). */
export const COMPANY_SECTORS = [
  { code: 'software', name_tr: 'Bilişim ve yazılım', name_en: 'IT and software' },
  { code: 'energy', name_tr: 'Enerji', name_en: 'Energy' },
  { code: 'other', name_tr: 'Diğer', name_en: 'Other' },
];

/** Go `searchOrgs` askıdaki şirketi de döndürür, `listCompanies` döndürmez (BE-184): `/sirketler`'de görünmemeli. */
export const ACTIVE_COMPANY_NAME = ORGS[COMPANY_ID]!.name;
export const SUSPENDED_COMPANY_NAME = 'Askıdaki Şirket A.Ş.';
const SEARCHED_COMPANY_CARDS = {
  ...COMPANY_CARDS,
  items: [
    ...COMPANY_CARDS.items,
    {
      org_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c77',
      kind: 'company' as const,
      name: SUSPENDED_COMPANY_NAME,
      slug: 'askidaki-sirket',
      verified: false,
    },
  ],
};
/** Sahiplik talepleri (WEB-077): biri temsilcinin, biri platformun kararı. `approver` yalnız platform listesinde. */
export const REP_CLAIM_CLUB = 'Temsilcili Kulüp';
export const PLATFORM_CLAIM_CLUB = 'Hassas Kulüp';
function clubClaims(request: Request) {
  const query = new URL(request.url).searchParams;
  const status = query.get('status');
  if (status && status !== 'pending') return { items: [], next_cursor: undefined };
  const platform = !query.has('university_org_id');
  const row = (
    suffix: string,
    name: string,
    approver: 'university_rep' | 'platform_admin',
  ): AdminClubClaimDTO => ({
    claim_id: `0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d${suffix}`,
    status: 'pending',
    club: {
      club_id: `0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e${suffix}`,
      name,
      university_id: UNIVERSITY_ID,
      claim_status: 'unclaimed',
      membership_private: false,
    },
    claimant: { user_id: ME.user_id, first_name: 'Deniz', last_name: 'Yılmaz' },
    role_in_club: 'Başkan',
    evidence_state: 'none',
    created_at: '2026-10-22T10:00:00Z',
    ...(platform ? { approver } : {}),
  });
  return {
    items: [
      row('01', REP_CLAIM_CLUB, 'university_rep'),
      row('02', PLATFORM_CLAIM_CLUB, 'platform_admin'),
    ],
    next_cursor: undefined,
  };
}
const CLUB_CARDS = {
  items: [
    {
      club_id: CLUB_ID,
      name: ORGS[CLUB_ID]!.name,
      slug: CLUB_SLUG,
      university_id: UNIVERSITY_ID,
      category: 'technology' as const,
      join_policy: 'open' as const,
      claim_status: 'claimed' as const,
      membership_private: false,
      member_count: 42,
      logo_public_url: undefined,
    },
  ],
  next_cursor: undefined,
};

/**
 * Public üniversite dizini (WEB-070): sabit kayıt, kulüp kartı aynı üniversitede. `org_id` panel kuruluşu değil: panelin
 * `listUniversities?org_id=` eşlemesi (`loadUniversityRecord`) "katalog kaydı yok" yolunda kalır. `q=bulunmayan` boş
 * sonuç verir (süzme Go'da).
 */
export const UNIVERSITY_NO_MATCH = 'bulunmayan';
const UNIVERSITY_CATALOG_ORG_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0e';
const FACULTY_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0f';
export const UNIVERSITY_RECORD = {
  university_id: UNIVERSITY_ID,
  org_id: UNIVERSITY_CATALOG_ORG_ID,
  name: 'Örnek Üniversitesi',
  short_name: 'ÖÜ',
  city: 'Ankara',
  type: 'state' as const,
};
const UNIVERSITY_DETAIL = {
  ...UNIVERSITY_RECORD,
  is_active: true,
  yok_code: 'ORNEK-OU',
  website_url: 'https://universite.example/',
  faculties: [{ faculty_id: FACULTY_ID, name: 'Mühendislik Fakültesi' }],
};
const UNIVERSITY_DEPARTMENTS = {
  items: [
    {
      department_id: EVENT_ID,
      faculty_id: FACULTY_ID,
      name: 'Bilgisayar Mühendisliği',
      degree_level: 'bachelor' as const,
      duration_years: 4,
      is_active: true,
      university: {
        university_id: UNIVERSITY_ID,
        org_id: UNIVERSITY_CATALOG_ORG_ID,
        name: UNIVERSITY_RECORD.name,
        city: UNIVERSITY_RECORD.city,
      },
    },
  ],
  next_cursor: undefined,
};

/** Fırsat çağrısı (WEB-084): şirketin ticari ("Tanıtım") staj çağrısı; öneride ve tür süzgeçli akışta. */
export const OPPORTUNITY_TITLE = 'Yaz stajı başvuruları';
const OPPORTUNITY_POST = getGetPostResponseMock({
  post_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f01',
  kind: 'opportunity_call',
  title: OPPORTUNITY_TITLE,
  body_json: {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Üçüncü ve dördüncü sınıflar.' }] },
    ],
  },
  author: {
    org_id: COMPANY_ID,
    kind: 'company',
    name: ORGS[COMPANY_ID]!.name,
    slug: ORGS[COMPANY_ID]!.slug,
    verified: true,
    logo_url: undefined,
  },
  media: [],
  commercial_label: true,
  like_count: 12,
  published_at: '2026-11-01T09:00:00Z',
  edited_at: undefined,
  event: undefined,
  opportunity: {
    type: 'internship',
    apply_via: 'contact_request',
    deadline: '2026-12-01',
    eligible_years: [3, 4],
    city: 'İstanbul',
    work_mode: undefined,
    external_url: undefined,
  },
  viewer: { liked: false, saved: false, following_author: false },
});

/**
 * Panelin "Senin için" bölümü (WEB-062, BE-174; fırsat WEB-084, BE-191): öneriler açık, bir etkinlik (asıl rozet +
 * "Yakında" ek rozeti), bir kulüp ve bir fırsat çağrısı ("Sınıfına uygun" + "Son başvuru yakında"); a11y taraması
 * bölümü dolu hâliyle görür.
 */
const RECOMMENDATIONS = {
  enabled: true,
  choice: 'default' as const,
  events: [{ event: EVENT, reasons: ['followed_org' as const, 'starting_soon' as const] }],
  // WEB-089: ilgi alanı gerekçesi (BE-204) kulüp kartında.
  clubs: [{ club: CLUB_CARDS.items[0]!, reasons: ['matches_interest' as const] }],
  opportunities: [
    { post: OPPORTUNITY_POST, reasons: ['eligible_year' as const, 'deadline_soon' as const] },
  ],
};

/** Tür süzgeçli akış (WEB-084): `kind=opportunity_call` → fırsat kartı + sonraki sayfa; süzgeçsiz istek taklit veriyle. */
export const FEED_KIND_CURSOR = 'firsat-sayfa-2';

/**
 * Konuşma (WEB-047): açık, öğrenci görünümünde şirket adı, şirket görünümünde öğrenci kimliği ve adı (BE-162b
 * `student_name`, düzey 3 sürerken), iki görünümde talebin konusu; mesajlarda uzun kırılmaz kelime ve satır sonu
 * (360 px'de taşmamalı) ile U+202E taşıyan eski bir metin (gösterimde etkisiz).
 */
const STUDENT_ID = ME.user_id;
export const CONVERSATION_SUBJECT = 'Yaz stajı görüşmesi';
const CONVERSATION: ConversationDTO = {
  conversation_id: CONVERSATION_ID,
  contact_request_id: CONTACT_REQUEST_ID,
  subject: CONVERSATION_SUBJECT,
  status: 'open',
  can_send: true,
  muted: false,
  unread_count: 1,
  last_activity_at: NOW,
  created_at: '2026-11-01T09:00:00Z',
};
const STUDENT_CONVERSATION: ConversationDTO = {
  ...CONVERSATION,
  company: {
    org_id: COMPANY_ID,
    kind: 'company',
    name: ORGS[COMPANY_ID]!.name,
    slug: COMPANY_SLUG,
  },
};
const COMPANY_CONVERSATION: ConversationDTO = {
  ...CONVERSATION,
  student_user_id: STUDENT_ID,
  student_name: { first_name: 'Deniz', last_name: 'Yılmaz' },
};

/** Kabul edilmiş iletişim talebi (BE-162b): Go `conversation_id` verir, "Konuşmaya git" doğrudan ona. */
const ACCEPTED_REQUEST = getGetMyContactRequestResponseMock({
  request_id: CONTACT_REQUEST_ID,
  status: 'accepted',
  conversation_id: CONVERSATION_ID,
  subject: CONVERSATION_SUBJECT,
  message: 'Staj programımız hakkında seninle görüşmek isteriz.',
  company: STUDENT_CONVERSATION.company!,
  created_at: '2026-10-31T09:00:00Z',
  expires_at: '2026-11-14T09:00:00Z',
  responded_at: '2026-11-01T09:00:00Z',
  opportunity_post: undefined,
});

/** Panel özeti (WEB-072): Go `status=pending` süzgecinin taklidi; talepler sayfası bütün talepleri okur. */
export const PENDING_REQUEST_SUBJECT = 'Kampüs elçiliği teklifi';

export const PENDING_REQUEST_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0e';
const PENDING_REQUEST = {
  ...ACCEPTED_REQUEST,
  request_id: PENDING_REQUEST_ID,
  status: 'pending' as const,
  subject: PENDING_REQUEST_SUBJECT,
  conversation_id: undefined,
  responded_at: undefined,
};

const MY_REGISTRATION: RegistrationSelfDTO = {
  registration_id: REGISTRATION_ID,
  status: 'confirmed',
  ticket_available: true,
  waitlist_position: null,
  created_at: NOW,
  event: {
    event_id: EVENT_ID,
    slug: EVENT_SLUG,
    title: EVENT.title,
    starts_at: EVENT.starts_at,
    ends_at: EVENT.ends_at,
    display_timezone: 'Europe/Istanbul',
    location_name: 'Kongre Merkezi',
    status: 'published',
  },
};

/**
 * Mesaj şikâyeti (BE-162b): Go hedef özeti vermez; moderatör kopyayı gerekçeyle okur (şikâyet edilen mesaj + öncesi,
 * eskiden yeniye).
 */
const MESSAGE_REPORT: AdminReportDTO = {
  report_id: MESSAGE_REPORT_ID,
  reason: 'harassment',
  status: 'open',
  reporter_user_id: STUDENT_ID,
  target_type: 'message',
  target_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d03',
  created_at: NOW,
  updated_at: NOW,
};
/**
 * Kuruluş şikâyeti (BE-180): şikâyet anındaki profil, değişmiş güncel profil, şikâyet sürerken değiştirilen logo. Uzun
 * adresler 360 px'de yatay kaydırma denetimi için.
 */
const ORG_REPORT: AdminReportDTO = {
  report_id: ORG_REPORT_ID,
  reason: 'spam',
  status: 'open',
  reporter_user_id: STUDENT_ID,
  target_type: 'org',
  target_id: CLUB_ID,
  created_at: NOW,
  updated_at: NOW,
  target: {
    type: 'org',
    open_reports: 1,
    trust_level: 'new',
    org_status: 'active',
    org: {
      org_id: CLUB_ID,
      kind: 'club',
      name: 'Yeni Kulüp Adı',
      slug: 'yeni-kulup',
      verified: false,
      description: 'Düzenlenmiş açıklama',
      website_url: 'https://yeni.koro.example/',
      logo_file_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c11',
      logo_url: 'https://s3.koro.example/media/yeni-logo.png?X-Amz-Signature=a',
      dropped_logos: [
        {
          file_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c12',
          url: 'https://s3.koro.example/media/ara-logo.png?X-Amz-Signature=b',
          dropped_at: NOW,
        },
      ],
      reported_snapshot: {
        name: 'Eski Kulüp Adı',
        description: 'Şikâyet edilen açıklama',
        website_url: `https://sikayet-konusu.koro.example/${'cok-uzun-yol/'.repeat(12)}`,
        social_links: { instagram: 'https://instagram.koro.example/eski-kulup' },
        logo_file_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c13',
        taken_at: NOW,
      },
    },
  },
};
/**
 * Gönderi şikâyeti (BE-160): şikâyet anındaki metin ve fırsat, şikâyetten sonra düzenlenmiş güncel gönderi. Uzun adres ve
 * bölünmez metin 360 px'de yatay kaydırma denetimi için.
 */
const POST_REPORT: AdminReportDTO = {
  report_id: POST_REPORT_ID,
  reason: 'scam_or_misleading_job',
  status: 'open',
  reporter_user_id: STUDENT_ID,
  target_type: 'post',
  target_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c15',
  created_at: NOW,
  updated_at: NOW,
  target: {
    type: 'post',
    open_reports: 1,
    trust_level: 'new',
    org_status: 'active',
    org: { org_id: CLUB_ID, kind: 'club', name: 'Kulüp', slug: 'kulup', verified: false },
    post: {
      post_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c15',
      title: 'Düzenlenmiş staj ilanı',
      status: 'published',
      kind: 'opportunity_call',
      audience_kind: 'public',
      commercial_flag: false,
      body_text: 'Başvuru ücretsizdir.',
      edited_at: '2026-11-03T10:00:00Z',
      media: [],
      dropped_media: [],
      opportunity: {
        type: 'internship',
        apply_via: 'external_url',
        external_url: 'https://yeni.koro.example/basvuru',
      },
      reported_snapshot: {
        title: 'Şikâyet edilen staj ilanı',
        body_text: `Başvuru ücreti 500 TL. ${'uzunbolunmezmetin'.repeat(12)}`,
        opportunity: {
          type: 'internship',
          apply_via: 'external_url',
          external_url: `https://sikayet-konusu.koro.example/${'cok-uzun-yol/'.repeat(12)}`,
        },
        taken_at: NOW,
      },
    },
  },
};
/**
 * Şikâyet kuyruğu (WEB-209, BE-300): Go listede hedef özeti yerine yalnız adı verir, mesaj şikâyetinde onu da vermez.
 * 200 karakterlik bölünmez başlık ve uzun kuruluş adı satırı taşırmamalı.
 */
export const REPORT_QUEUE_NAMES = {
  unbroken: 'uzunbolunmezbaslik'.repeat(12).slice(0, 200),
  org: 'Uluslararası İlişkiler ve Karşılaştırmalı Siyaset Araştırmaları Topluluğu',
};
const REPORT_QUEUE: AdminReportDTO[] = [
  { ...POST_REPORT, target: undefined, target_name: REPORT_QUEUE_NAMES.unbroken },
  { ...ORG_REPORT, target: undefined, target_name: REPORT_QUEUE_NAMES.org },
  MESSAGE_REPORT,
  // Yazışma kapanmadan önce açılmış talep şikâyeti kuyrukta kalır (BE-304).
  INQUIRY_REPORT,
];
const REPORTED_MESSAGES: ReportedMessagesDTO = {
  report_id: MESSAGE_REPORT_ID,
  conversation_id: CONVERSATION_ID,
  message_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d03',
  reported_side: 'company',
  company: STUDENT_CONVERSATION.company!,
  company_status: 'active',
  student_user_id: STUDENT_ID,
  taken_at: NOW,
  messages: [
    {
      message_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d02',
      sender_side: 'student',
      sender_user_id: STUDENT_ID,
      reported: false,
      text: `Merhaba, ilanınızla ilgileniyorum. ${'a'.repeat(80)}`,
      sent_at: '2026-11-02T09:02:00Z',
    },
    {
      message_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d03',
      sender_side: 'company',
      sender_user_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0a',
      reported: true,
      text: 'Teşekkürler! Salı 14.00 uygun mu?\nAdres: Örnek Plaza, kat 3.',
      sent_at: '2026-11-02T09:03:00Z',
    },
  ],
};

function conversationMessages(view: 'student' | 'company'): MessageDTO[] {
  const message = (n: number, side: 'student' | 'company', text: string): MessageDTO => ({
    message_id: `0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d0${n}`,
    conversation_id: CONVERSATION_ID,
    sender_side: side,
    mine: side === view,
    text,
    created_at: `2026-11-02T09:0${n}:00Z`,
  });
  // Go en yeni önce verir.
  return [
    message(3, 'company', 'Teşekkürler! Salı 14.00 uygun mu?\nAdres: Örnek Plaza, kat 3.'),
    message(2, 'student', `Merhaba, ilanınızla ilgileniyorum. ${'a'.repeat(80)}`),
    message(1, 'company', 'Eski kayıt: fatura\u202etxt.exe'),
  ];
}

/** Panel istatistikleri (WEB-049): sabit ve gerçekçi sayılar (tahminler kovalı, bir değer 10 altı/bastırılmış). */
const RANGE = { from: '2026-10-04', to: '2026-10-31' };
const kc = (pairs: Record<string, number>) =>
  Object.entries(pairs).map(([key, count]) => ({ key, count }));
const est = (count: number | null) => ({ below_threshold: count === null, count });

/**
 * Toplama özeti (BE-231; WEB-FAZ-A genel bakışı, WEB-101 şeridi): onay kuyruğunda 9 kayıt, bir kaynak hata veriyor,
 * sessiz kaynak yok. Harcama tavanın %80'inin altında (şerit uyarı renginde değil).
 */
const INGEST_SUMMARY = {
  pending_review: 9,
  last_run_at: '2026-10-31T09:00:00Z',
  sources: { healthy: 5, silent: 0, failing: 1, paused: 1, total: 7 },
  month: {
    start: '2026-09-30T21:00:00Z',
    spend_usd_micros: 12_400_000,
    cap_usd_micros: 50_000_000,
    calls: 1240,
  },
};

/** Toplamadan çıkan hesaplar (BE-253, WEB-135): kaynağı duran, hiç kaynağı olmayan ("adı denetle") ve bir takvim. */
const SOCIAL_OPT_OUTS = {
  items: [
    { platform: 'instagram' as const, handle: 'ornek.kulup', created_at: NOW, sources: 2 },
    {
      platform: 'x' as const,
      handle: 'ornek_topluluk',
      created_at: '2026-10-28T12:30:00Z',
      sources: 0,
    },
    {
      platform: 'luma' as const,
      handle: 'ornek-takvim',
      created_at: '2026-10-21T08:15:00Z',
      sources: 1,
    },
  ],
  next_cursor: undefined,
};

/**
 * Eşleme kuyruğu (BE-223, WEB-147): kulübün sitesinde bulunan ve onaya kadar okunmayan hesap; içe aktarılmış, okunan
 * hesap; "yanlış eşleme" denip durdurulmuş hesap.
 */
const matchSource = (n: number, handle: string, fields: Partial<IngestSourceDTO>) => ({
  id: `0190a000-0000-7000-8000-00000000147${n}`,
  kind: 'social' as const,
  adapter: 'instagram_public',
  url: `https://www.instagram.com/${handle}/`,
  host: 'www.instagram.com',
  handle,
  label: `Instagram @${handle}`,
  university_id: UNIVERSITY_ID,
  club_id: CLUB_ID,
  club_name: ORGS[CLUB_ID]!.name,
  club_verified: false,
  interval_hours: 24,
  enabled: false,
  health: 'paused' as const,
  month_calls: 0,
  fail_count: 0,
  zero_yield_runs: 0,
  created_at: NOW,
  updated_at: NOW,
  ...fields,
});
export const MATCH_SOURCES = [
  matchSource(1, 'ornek.robotik', {
    found_via: 'club_site',
    club_match_score: 80,
    paused_reason: 'match_review',
  }),
  matchSource(2, 'ornek_topluluk', {
    found_via: 'import',
    club_match_score: 30,
    enabled: true,
    health: 'healthy',
  }),
  matchSource(3, 'baska.ornek', {
    found_via: 'import',
    club_match_score: 0,
    club_match_refused: true,
    paused_reason: 'admin',
  }),
];
/** Eşleme süzgecini Go gibi uygular; süzgeç yoksa (Kaynaklar) sözleşmeden üretilen liste. */
function matchSources(request: Request) {
  const refused = new URL(request.url).searchParams.get('club_match_refused');
  if (!refused) {
    // Üretilen kimlik UUID değildir; satırın bağlantısı (`?secili=<uuid>`) paneli açabilsin.
    const list = getAdminListIngestSourcesResponseMock();
    const items = list.items.map((source, i) => ({
      ...source,
      id: `0190a000-0000-7000-8000-0000000005${String(i).padStart(2, '0')}`,
    }));
    return { ...list, items };
  }
  return { items: MATCH_SOURCES.filter((s) => String(!!s.club_match_refused) === refused) };
}

const ADMIN_STATS = {
  range: RANGE,
  queues: {
    org_reviews: 3,
    club_claims: 5,
    content_reports: 2,
    kvkk_requests: 1,
    student_documents: 0,
    tax_id_reviews: 0,
    oldest_waiting_at: {
      org_reviews: `${addDays(EVENT_TODAY, -6)}T09:00:00Z`,
      club_claims: `${addDays(EVENT_TODAY, -2)}T09:00:00Z`,
      content_reports: `${EVENT_TODAY}T05:00:00Z`,
      kvkk_requests: `${addDays(EVENT_TODAY, -11)}T09:00:00Z`,
      student_documents: null,
      tax_id_reviews: null,
    },
  },
  clubs: { active_in_range: 17 },
  users: {
    total: 1840,
    new_in_range: 120,
    email_verified: 1710,
    verified_students: 1320,
    by_status: kc({ active: 1700, pending_email: 120, suspended: 4, erased: 16 }),
    by_persona: kc({ student: 1600, club: 150, company: 70, university: 20 }),
  },
  orgs: {
    new_in_range: 9,
    by_kind: [
      { kind: 'club' as const, total: 64, new_in_range: 6, by_status: kc({ active: 60 }) },
      { kind: 'company' as const, total: 18, new_in_range: 3, by_status: kc({ active: 15 }) },
    ],
  },
  content: {
    posts_by_status: kc({ published: 310, draft: 22, hidden: 3 }),
    published_in_range: 48,
    reports_by_status: kc({ open: 2, dismissed: 7 }),
    reports_in_range: 9,
  },
  events: {
    upcoming: 14,
    held_in_range: 21,
    cancelled_in_range: 1,
    registered: 930,
    checked_in: 702,
    attendance_rate: 0.755,
  },
};

const metric = (
  name: string,
  unit: 'count' | 'ratio' | 'average' | 'kurus',
  numerator: number | null,
  denominator: number | null,
  value: number | null,
) => ({ metric: name, unit, numerator, denominator, value, suppressed: numerator === null });

/**
 * Go gibi: aralık verilmezse bugün dahil son 30 gün. Seçilen dönemde etkileşimde bulunan öğrenci sayısı başkadır;
 * grafikler (WEB-198) yine son 30 günün sayısını gösterir.
 */
function productMetrics(request: Request) {
  const from = new URL(request.url).searchParams.get('from');
  const today = todayIn(new Date(E2E_NOW));
  return {
    ...PRODUCT_METRICS,
    from: from ?? dayString(dayNumber(today)! - 29),
    to: today,
    period: PRODUCT_METRICS.period.map((m) =>
      from && m.metric === 'engaged_verified_students' ? { ...m, numerator: 96, value: 96 } : m,
    ),
  };
}

/** Pazartesiden başlayan son 12 hafta (BE-293): ilk ikisi 10'dan az, ortada bir hafta ölçülmemiş. */
const WEEKLY = [null, null, 214, 288, 351, undefined, 506, 588, 655, 742, 801, 852].flatMap(
  (count, i) => {
    const today = dayNumber(EVENT_TODAY)!;
    const monday = today - ((today + 3) % 7) - (11 - i) * 7;
    return count === undefined
      ? []
      : [
          {
            week_start: dayString(monday),
            day: dayString(Math.min(monday + 6, today)),
            count,
            suppressed: count === null,
          },
        ];
  },
);

const PRODUCT_METRICS = {
  as_of: NOW,
  active_students_weekly: WEEKLY,
  period: [
    metric('engaged_verified_students', 'count', 412, null, 412),
    metric('event_attendance_rate', 'ratio', 702, 930, 0.755),
    metric('contact_request_acceptance_rate', 'ratio', null, null, null),
    metric('targeted_post_engagement_rate', 'ratio', 88, 640, 0.138),
    metric('paying_companies', 'count', 6, null, 6),
    metric('revenue_per_paying_company', 'kurus', 4500000, 6, 750000),
    metric('package_renewal_rate', 'ratio', 1, 2, 0.5),
  ],
  current: [
    metric('verified_active_students', 'count', 860, 1320, 860),
    metric('data_freshness_rate', 'ratio', 1100, 1500, 0.733),
    metric('verified_clubs', 'count', 41, 60, 41),
    metric('active_members_per_verified_club', 'average', 2050, 41, 50),
    metric('discoverability_rate', 'ratio', 600, 1500, 0.4),
  ],
};

const clubEvent = (
  id: number,
  title: string,
  day: number,
  registered: number,
  checkedIn: number | null,
) => ({
  event_id: `0b8f7a52-3c1e-4c55-9a51-6d2a1f0e8a0${id}`,
  title,
  starts_at: `${addDays(EVENT_TODAY, -day)}T15:00:00Z`,
  ends_at: `${addDays(EVENT_TODAY, -day)}T18:00:00Z`,
  status: 'completed' as const,
  held: true,
  checkin_enabled: checkedIn !== null,
  registered,
  checked_in: checkedIn ?? 0,
  no_show: checkedIn === null ? 0 : registered - checkedIn,
  attendance_rate: checkedIn === null ? null : Math.round((checkedIn / registered) * 1000) / 1000,
});

/** İçinde olunan aydan `n` ay öncesi (`YYYY-MM`). */
const monthBack = (n: number) => {
  const [year, month] = EVENT_TODAY.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 - n, 15)).toISOString().slice(0, 7);
};

/**
 * Kulüp istatistiği (BE-291): biri henüz yapılmamış, biri 10 kayıttan az, biri okutmasız etkinlik. Taklit dizileri dört
 * öğeye kısaltır (`sanitize`).
 */
const CLUB_STATS = {
  range: { from: `${monthBack(11)}-01`, to: EVENT_TODAY },
  members: {
    active: 148,
    pending_requests: 3,
    joined_in_range: 88,
    left_in_range: 13,
    net_growth: 75,
    monthly: [
      [0, 0],
      [21, 0],
      [17, 1],
      [6, 0],
      [4, 2],
      [2, 1],
      [0, 0],
      [1, 0],
      [8, 2],
      [14, 3],
      [6, 1],
      [9, 3],
    ].map(([joined, left], i) => ({ month: monthBack(11 - i), joined: joined!, left: left! })),
  },
  events: {
    count: 4,
    cancelled: 0,
    registered: 128,
    checked_in: 57,
    no_show: 31,
    attendance_registered: 88,
    attendance_checked_in: 57,
    attendance_rate: 0.648,
    partial: false,
    items: [
      {
        event_id: EVENT_ID,
        title: 'Bahar Kariyer Günü',
        starts_at: `${EVENT_TODAY}T20:59:00Z`,
        ends_at: `${EVENT_TODAY}T21:00:00Z`,
        status: 'published' as const,
        held: false,
        checkin_enabled: true,
        registered: 42,
        checked_in: 0,
        no_show: 0,
        attendance_rate: null,
      },
      clubEvent(1, 'Yapay Zekâ Söyleşisi', 6, 80, 52),
      clubEvent(2, 'Kitap Kulübü', 26, 8, 5),
      clubEvent(3, 'Film Gecesi', 60, 40, null),
    ],
  },
  sponsorship: { orders: 2, by_status: kc({ paid: 1, completed: 1 }) },
};

const CLUB_MONTH = { from: addDays(EVENT_TODAY, -29), to: EVENT_TODAY };

/** Son 30 günün istatistiği (ana sayfadaki sayıların cümleleri). */
const CLUB_MONTH_STATS = {
  ...CLUB_STATS,
  range: CLUB_MONTH,
  members: { ...CLUB_STATS.members, joined_in_range: 12, left_in_range: 3, net_growth: 9 },
  events: {
    ...CLUB_STATS.events,
    count: 3,
    registered: 88,
    items: CLUB_STATS.events.items.slice(0, 3),
  },
};

/** İlk kayıttan etkinliğe `until` gün kalana kadar gün gün toplam kayıt (BE-293). */
const trendDays = (startsIn: number, until: number, counts: number[]) =>
  counts.map((registered, i) => {
    const days_left = until + counts.length - 1 - i;
    return { date: addDays(EVENT_TODAY, startsIn - days_left), days_left, registered };
  });

/** Sıradaki etkinliğin kayıtları, bir önceki etkinlikle (WEB-202). */
const CLUB_TREND = {
  next: {
    event_id: CLUB_NEXT_EVENT.event_id,
    title: CLUB_NEXT_EVENT.title,
    starts_at: CLUB_NEXT_EVENT.starts_at,
    days: trendDays(9, 9, [3, 7, 9, 10, 14, 19, 22, 23, 25, 31, 36, 38, 42]),
  },
  previous: {
    event_id: CLUB_STATS.events.items[1]!.event_id,
    title: CLUB_STATS.events.items[1]!.title,
    starts_at: CLUB_STATS.events.items[1]!.starts_at,
    days: trendDays(
      -6,
      0,
      [
        2, 4, 5, 5, 8, 11, 12, 12, 15, 17, 18, 20, 21, 24, 26, 26, 29, 30, 31, 35, 41, 47, 52, 58,
        66, 71, 77, 80,
      ],
    ),
  },
};

/** Kulüp ana sayfası (`getOrgHomeSummary`; WEB-197). */
const CLUB_HOME = {
  org_kind: 'club' as const,
  range: CLUB_MONTH,
  next_event: {
    event_id: CLUB_NEXT_EVENT.event_id,
    title: CLUB_NEXT_EVENT.title,
    starts_at: CLUB_NEXT_EVENT.starts_at,
    ends_at: CLUB_NEXT_EVENT.ends_at,
    registered: 42,
  },
  todos: [
    { key: 'membership_requests' as const, count: 3, more: false },
    { key: 'event_suggestions' as const, count: 0, more: false },
    { key: 'orders_to_deliver' as const, count: 1, more: false },
    { key: 'payout_account_missing' as const, count: 0, more: false },
  ],
  metrics: [
    { key: 'members' as const, format: 'count' as const, value: 148 },
    { key: 'registrations' as const, format: 'count' as const, value: 88 },
    { key: 'attendance_rate' as const, format: 'rate' as const, value: 0.648 },
    { key: 'sponsorship_orders' as const, format: 'count' as const, value: 2 },
  ],
};

/** Şirket ana sayfası (`getOrgHomeSummary`; koro-design `panel-ornek.mjs` `ANA_SAYFA`): yapılacaklar + 4 ölçü. */
const COMPANY_HOME = {
  org_kind: 'company' as const,
  range: RANGE,
  todos: [
    { key: 'orders_awaiting_payment' as const, count: 1, more: false },
    { key: 'deliveries_to_confirm' as const, count: 3, more: false },
    // WEB-188: zamanı gelen adımlar (kendi kapısı; bekleyenlerde son satır).
    { key: 'pipeline_due' as const, count: 2, more: false },
  ],
  metrics: [
    { key: 'posts_published' as const, format: 'count' as const, value: 6 },
    { key: 'contact_requests_sent' as const, format: 'count' as const, value: 14 },
    { key: 'contact_acceptance_rate' as const, format: 'rate' as const, value: 0.5 },
    { key: 'orders_placed' as const, format: 'count' as const, value: 2 },
  ],
};

const COMPANY_STATS = {
  range: RANGE,
  audience: {
    active_segments: 2,
    segments: [
      {
        segment_id: EVENT_ID,
        name: 'Bilgisayar mühendisliği 3. ve 4. sınıf',
        estimate: est(250),
        counted_at: NOW,
      },
      { segment_id: REGISTRATION_ID, name: 'Robotik kulübü üyeleri', estimate: est(null) },
    ],
  },
  posts: { published: 4, targeted: 1, likes: 87, saves: 12 },
  dispatches: { count: 1, by_status: kc({ completed: 1 }), eligible: est(250), sent: est(200) },
  contact_requests: { sent: 5, by_status: kc({ accepted: 2, pending: 3 }), acceptance_rate: 1 },
  package: [
    { feature: 'contact_request' as const, total: 20, used: 5, remaining: 15 },
    {
      feature: 'discovery_access' as const,
      total: 1,
      used: 0,
      remaining: 1,
      access_until: '2027-01-31T21:00:00Z',
    },
  ],
  // WEB-085 (BE-189): bir etkinlik dolu (kanıt reddi, eşik altı katılım), biri okunamayan.
  sponsorship: {
    orders: 3,
    by_status: kc({ completed: 1, in_fulfilment: 2 }),
    lines: 4,
    by_fulfillment: kc({ fulfilled: 2, marked: 1, pending: 1 }),
    delivered: 2,
    awaiting_delivery: 1,
    awaiting_confirmation: 1,
    event_count: 2,
    events: [
      {
        event_id: REGISTRATION_ID,
        title: 'Robot Yarışması Hazırlık Atölyesi',
        starts_at: '2026-10-18T12:00:00Z',
        status: 'completed' as const,
        held: true,
        organizer_org_id: CLUB_ID,
        organizer_name: 'Robotik Kulübü',
        organizer_kind: 'club' as const,
        orders: 2,
        order_statuses: kc({ completed: 1, in_fulfilment: 1 }),
        lines: 3,
        by_fulfillment: kc({ fulfilled: 2, marked: 1 }),
        delivered: 2,
        has_evidence: true,
        evidence_attached: 2,
        evidence_rejected: 1,
        last_ordered_at: NOW,
        participation: { registered: est(40), checked_in: est(null) },
      },
      {
        event_id: EVENT_ID,
        title: '',
        held: false,
        organizer_org_id: CLUB_ID,
        organizer_name: 'Robotik Kulübü',
        organizer_kind: 'club' as const,
        orders: 1,
        order_statuses: kc({ in_fulfilment: 1 }),
        lines: 1,
        by_fulfillment: kc({ pending: 1 }),
        delivered: 0,
        has_evidence: false,
        evidence_attached: 0,
        evidence_rejected: 0,
        last_ordered_at: NOW,
        participation: null,
      },
    ],
  },
};

const UNIVERSITY_STATS = {
  range: { from: '2025-12-01', to: '2026-10-31' },
  students: {
    total: est(1300),
    new_in_range: est(150),
    by_degree_level: kc({ bachelor: 1100, master: 150 }),
    by_class_year: kc({ '1': 300, '2': 300, '3': 250, '4': 250 }),
    by_department: kc({ [EVENT_ID]: 300 }),
    by_faculty: kc({ [REGISTRATION_ID]: 600 }),
  },
  clubs: {
    total: 40,
    claimed: 31,
    active_in_range: 12,
    events_in_range: 25,
    participants: est(900),
    items: [{ org_id: CLUB_ID, name: 'Robotik Kulübü', events: 5, participants: est(200) }],
  },
  pending: { club_claims: 2, offering_approvals: 1 },
};

/** Web push (WEB-058): açık, geçerli bir VAPID genel anahtarıyla (bildirim ayarlarında bölüm hep çizilir). */
export const VAPID_PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

/**
 * Şikâyet uçları (BE-169): 201 = yeni şikâyet, 200 = okurun aynı hedefteki açık şikâyeti. Orval'ın ürettiği işleyici
 * ilk başarılı yanıtı (200) verir; taklit Go'nun ilk şikâyetteki yanıtını (201) versin.
 */
const REPORT_PATHS = [
  '*/api/v1/reports',
  '*/api/v1/me/conversations/:conversationId/messages/:messageId/report',
  '*/api/v1/orgs/:orgId/conversations/:conversationId/messages/:messageId/report',
];

/**
 * Herkese açık hukuki metin sayfaları (WEB-073): aydınlatma yayımlı, koşullar yayımsız; envanter (360 px + axe) ikisini
 * de gezer. Yalnız bu sayfaların `kind` süzgeçli isteği; kayıt formu (süzgeçsiz) üretilmiş yanıtla kalır.
 */
export const LEGAL_PRIVACY_NOTICE = {
  notice_version_id: '0190a000-0000-7000-8000-0000000000e1',
  kind: 'privacy_notice',
  audience: 'all',
  locale: 'tr-TR',
  version: '2026.11.01',
  title: 'E2E sınama başlığı',
  // WEB-081: Markdown işleyicisi (başlık, hizalı tablo, bağlantı) ve kapalı yüzeyler (ham HTML, javascript:, görsel).
  body_md: [
    'E2E sınama gövdesi, gerçek metin değildir.',
    '',
    '# Saklama süreleri',
    '',
    '| Veri | Süre |',
    '|:-----|-----:|',
    '| Kimlik | 10 yıl |',
    '',
    'Başvuru: [KVKK Kurumu](https://www.kvkk.gov.tr/) · [tıkla](javascript:alert(1))',
    '',
    '<script>window.__e2eXss = 1</script>',
    '',
    '![piksel](https://evil.example/p.png)',
  ].join('\n'),
  body_sha256: 'd'.repeat(64),
  status: 'published',
  published_at: '2026-11-01T09:00:00Z',
};

/**
 * İlgi alanları ve güvenlik bildirimleri (WEB-089; BE-204, BE-205): öğrenci profilinde ilgi alanı yok (panelde "İlgi
 * alanlarını seç" bağlantısı, profilde boş seçim); bildirim tercihlerinde güvenlik (kilitli) ve etkinlik güncellemeleri
 * (düzenlenebilir) e-posta + tarayıcı kanalında. Taklit her diziyi 4 öğeye kırptığı için (`mock-api.ts` `sanitize`,
 * sabit veri dahil) tablo 4 satır; dört kanalın kilidi birim testinde. Bildirim listesinin başında `/me/security` bağlantılı bir güvenlik bildirimi (kalkan rozeti). Taklidin geri kalanı
 * üretilmiş yanıtla kalır (aynı istek tohumu).
 */
export const SECURITY_NOTIFICATION_TITLE = 'Parolan değiştirildi';
const PREFERENCE_CATEGORIES = ['security', 'event_updates'] as const;
const PREFERENCE_CHANNELS = ['email', 'web_push'] as const;
const NOTIFICATION_PREFERENCES = {
  items: PREFERENCE_CATEGORIES.flatMap((category) =>
    PREFERENCE_CHANNELS.map((channel) => ({ category, channel, enabled: true })),
  ),
};

/**
 * Telefon bölümünün durumları (WEB-074, BE-186). Oturum değeri hesabı seçer: `getMe` parola kanıtlı (TOTP kapalı),
 * rolsüz hesap döndürür. Değer anlamsızdır, yalnız taklit okur; tarayıcı istekleri cookie'siz taklide gider.
 */
export const PHONE_STATES = {
  'e2e-sms-sifirlama-kapali': { sms_reset_allowed: true },
  'e2e-sms-sifirlama-bekliyor': {
    sms_reset_allowed: true,
    sms_reset_enabled: true,
    sms_reset_active_from: '2099-01-08T10:00:00Z',
  },
  'e2e-sms-adimi': { sms_mfa_enabled: true },
};

/**
 * SMS ile parola sıfırlamanın 1. adımı (BE-240, WEB-127; `verifyPasswordResetSmsCode`): sabit belirteç. E2e akışı
 * 2. adımda (`completePasswordResetSms`) aynısının gittiğini ve adrese/depoya düşmediğini denetler.
 */
export const RESET_GRANT = {
  reset_token: 'ZTJlLXNtcy1yZXNldC1ncmFudC1XRUIxMjctdG9rZW4',
  expires_at: '2026-11-02T10:10:00Z',
};

/**
 * Doğum tarihi istemi (WEB-088, BE-202): bu oturum değerinde `getMe` doğum tarihi olmayan öğrenciyi döndürür
 * (`birth_date_required`, `is_minor`). Taklit durumsuzdur; tarih kaydı testte oturum değerini değiştirerek gösterilir.
 */
export const BIRTH_DATE_SESSION_VALUE = 'e2e-dogum-tarihi';

/**
 * Kayıt bilgilerinin onayı (WEB-150, BE-269): bu oturum değerinde `getMe` `signup_details_unconfirmed` döndürür, doğum
 * tarihi de yoktur.
 */
export const SIGNUP_DETAILS_SESSION_VALUE = 'e2e-kayit-bilgisi';

/** Koşul kabulü bekleyen hesap (WEB-214): bu oturum değerinde `getMe.terms` yeni sürümün kabulünü ister. */
export const TERMS_SESSION_VALUE = 'e2e-kosul-kabulu';

/** Girişin tek reddi (WEB-150, BE-269): tarayıcı isteğine `route.fulfill` ile verilir. */
export const LOGIN_REFUSED = {
  status: 401,
  contentType: 'application/problem+json',
  json: {
    type: 'urn:koro:problem:identity.invalid_credentials',
    title: 'Invalid credentials',
    status: 401,
    code: 'identity.invalid_credentials',
  },
};

/**
 * Askıdaki şirket (WEB-140; BE-252, WEB-134): bu oturum değerinde sabit şirket `suspended`, askı zamanı ve kuruluşa
 * yazılan gerekçeyle döner (panel bandı, öğrenci sayfaları ve teslim düğmeleri).
 */
export const SUSPENDED_COMPANY_SESSION_VALUE = 'e2e-askida';

/**
 * İki adımlı doğrulama isteyen rol (WEB-193; Go `authz.mfa_required`): bu oturum değerlerinde kurum ve yönetim
 * panelinin veri okumaları 403 döner. `SETUP`: hesapta doğrulama uygulaması yok (kurulum gerekir); `VERIFY`: kurulu
 * ama bu oturum doğrulanmamış (kod gerekir). Kabuğun okudukları (`getMe`, `getOrg`, üyelikler) açık kalır.
 */
export const MFA_SETUP_SESSION_VALUE = 'e2e-mfa-kurulum';
export const MFA_VERIFY_SESSION_VALUE = 'e2e-mfa-kod';

const hasSession = (request: Request, value: string) =>
  request.headers.get('cookie')?.includes(`=${value}`) ?? false;

const mfaRequired: HttpResponseResolver = ({ request }) =>
  hasSession(request, MFA_SETUP_SESSION_VALUE) ||
  hasSession(request, MFA_VERIFY_SESSION_VALUE) ||
  inquiriesNeedMfa(request)
    ? HttpResponse.json(
        {
          type: 'urn:koro:problem:authz.mfa_required',
          title: 'Multi-factor authentication required',
          status: 403,
          code: 'authz.mfa_required',
        },
        { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
      )
    : undefined;

const IMPORTED_EVENT: ImportedEventDTO = {
  id: IMPORTED_EVENT_ID,
  kind: 'imported',
  label: 'Otomatik toplandı',
  ended: false,
  title: IMPORTED_EVENT_TITLE,
  starts_at: `${addDays(EVENT_TODAY, 10)}T13:00:00Z`,
  all_day: false,
  category: 'workshop',
  location_text: 'Mühendislik Fakültesi B-204',
  source_url: `https://${IMPORTED_SOURCE_HOST}/etkinlikler/robotik-atolyesi`,
  source_host: IMPORTED_SOURCE_HOST,
  source_kind: 'web',
  source_handle: IMPORTED_SOURCE_HOST,
  first_seen_at: '2026-11-20T09:00:00Z',
  university_id: UNIVERSITY_ID,
};

// WEB-158: Next sunucusunun aynı adresi farklı isteklerde yeniden okuduğunu sınamak için.
// Her test kendi kimliğini kullanır. Yalnız taklitteki durum değişir, gerçek API'de bu yol yok.
const importedEventStates = new Map<string, 'published' | 'cancelled' | 'expired'>();

/**
 * Kurum seçici ve seçici sayfaları (WEB-096): oturumdaki kişinin etkin üyelikleri sabit. Her türde birden çok yönetilen
 * kurum ya da hiç yok: tek kurumda seçici sayfası doğrudan panele yönlenir, rota envanteri istenen yolda kalmalı.
 */
const MY_MEMBERSHIPS = {
  items: [
    { id: CLUB_ID, kind: 'club', name: ORGS[CLUB_ID]!.name, role: 'club_admin' },
    {
      id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c21',
      kind: 'club',
      name: 'Satranç Kulübü',
      role: 'club_admin',
    },
    { id: COMPANY_ID, kind: 'company', name: ORGS[COMPANY_ID]!.name, role: 'company_owner' },
    {
      id: TAX_REVIEW_COMPANY_ID,
      kind: 'company',
      name: TAX_REVIEW_COMPANY_NAME,
      role: 'company_admin',
    },
  ].map(({ id, kind, name, role }) => ({
    membership_id: `m-${id}`,
    org: { org_id: id, kind, name },
    role,
    status: 'active',
    joined_at: NOW,
  })),
};

/**
 * Görüntü hâlleri (WEB-141; yalnız `e2e-shots/`). Sunucunun okuduğu yanıtlar yalnız bu oturum değerinde döner, öteki
 * testlerin yanıtı değişmez. Tarayıcının okudukları (bilet, keşif, sepet önizlemesi; istek cookie'siz gelir) sabittir.
 * Tutarlar kuruştur ve 100.000'i geçmez (`mock-api.ts` `sanitize` büyük tam sayıyı böler).
 */
export const SHOTS_SESSION_VALUE = 'e2e-goruntu';
const shotsOnly =
  (body: object): HttpResponseResolver =>
  ({ request }) =>
    request.headers.get('cookie')?.includes(`=${SHOTS_SESSION_VALUE}`)
      ? HttpResponse.json(body)
      : undefined;

const SHOTS_REGISTRATION: RegistrationSelfDTO = {
  ...MY_REGISTRATION,
  confirmed_at: NOW,
  event: {
    ...MY_REGISTRATION.event,
    org: { org_id: CLUB_ID, kind: 'club', name: ORGS[CLUB_ID]!.name, slug: CLUB_SLUG },
  },
};
export const TICKET_MANUAL_CODE = 'K7M4-92QX';
const TICKET: TicketDTO = {
  ticket_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e10',
  event: EVENT,
  issued_at: NOW,
  manual_code: TICKET_MANUAL_CODE,
  qr_payload: `KORO1:e2e${'A'.repeat(40)}`,
  version: 1,
};

/** Hiç doğrulanmamış öğrenci: yöntem formu (hesabın doğum tarihi kayıtlı). */
const EDU_NONE: MyEduVerificationDTO = { status: 'none' };

const PACKAGE_DELIVERABLES = [
  { key: 'stand', label: 'Etkinlik alanında stant' },
  { key: 'logo', label: 'Afişte logo' },
];
/** Teslimi bildirilmiş kalem: "Sıradaki adım" kartında onay ve itiraz düğmeleri. */
const ORDER_TO_CONFIRM: OrderDTO = {
  order_id: COMPANY_ID,
  order_no: 'KRO-2026-000141',
  org_id: COMPANY_ID,
  view: 'buyer',
  status: 'in_fulfilment',
  model_code: 'A',
  currency: 'TRY',
  placed_at: '2026-10-20T09:00:00Z',
  paid_at: '2026-10-22T09:00:00Z',
  subtotal_amount: 80_000,
  vat_amount: 16_000,
  total_amount: 96_000,
  payable_amount: 96_000,
  paid_amount: 96_000,
  lines: [
    {
      line_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e11',
      offering_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e12',
      title_snapshot: 'Kariyer günü standı',
      seller: { org_id: CLUB_ID, name: ORGS[CLUB_ID]!.name },
      deliverables: PACKAGE_DELIVERABLES,
      quantity: 1,
      unit_price_amount: 80_000,
      net_amount: 80_000,
      vat_rate_bp: 2000,
      vat_amount: 16_000,
      vat_withheld_amount: 0,
      gross_amount: 96_000,
      buyer_fee_amount: 0,
      payable_amount: 96_000,
      fulfillment_status: 'marked',
      awaiting_confirmation: true,
      has_fulfillment_evidence: true,
      fulfillment_evidence_file_state: 'clean',
      dispute_window_ends_at: '2026-11-12T09:00:00Z',
    },
  ],
};

/** Dolu sepet: satırlar `sessionStorage` kaydıyla (`features/purchases/cart/store.ts`), önizleme bu yanıtla. */
export const CART_LINES = [
  {
    offering_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e12',
    quantity: '1',
    title: 'Kariyer günü standı',
  },
  {
    offering_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e13',
    quantity: '2',
    title: 'Bültende tanıtım',
  },
];
export const CART_USER_ID = ME.user_id;
const CART_UNIT_AMOUNTS = [40_000, 10_000];
const cartQuoteLines = CART_LINES.map((line, i) => {
  const unit = CART_UNIT_AMOUNTS[i]!;
  const net = unit * Number(line.quantity);
  const vat = net * 0.2;
  return {
    offering_id: line.offering_id,
    title_snapshot: line.title,
    seller: { org_id: CLUB_ID, name: ORGS[CLUB_ID]!.name },
    deliverables: PACKAGE_DELIVERABLES,
    quantity: Number(line.quantity),
    unit_price_amount: unit,
    net_amount: net,
    vat_rate_bp: 2000,
    vat_amount: vat,
    vat_withheld_amount: 0,
    gross_amount: net + vat,
    buyer_fee_amount: 0,
    payable_amount: net + vat,
  };
});
const CART_QUOTE: OrderQuoteDTO = {
  currency: 'TRY',
  model_code: 'A',
  lines: cartQuoteLines,
  subtotal_amount: 60_000,
  vat_amount: 12_000,
  vat_withheld_amount: 0,
  buyer_fee_amount: 0,
  total_amount: 72_000,
  payable_amount: 72_000,
  koro_collect_amount: 72_000,
  direct_to_payee_amount: 0,
};
const BUYER_PARTIES: LegalPartyList = {
  items: [
    {
      party_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7e14',
      org_id: COMPANY_ID,
      kind: 'buyer_company',
      legal_type: 'company',
      title: ORGS[COMPANY_ID]!.name,
      status: 'verified',
      verified_at: NOW,
      vat_status: 'vat_payer',
      tax_ids_masked: true,
      documents: [],
      created_at: NOW,
      updated_at: NOW,
    },
  ],
};

export const DISCOVERY_DEPARTMENT = 'Endüstri Mühendisliği';
const anonProfile = (
  anonId: string,
  classYear: number,
  department: string,
  skills: readonly string[],
): DiscoveryProfileList['items'][number] => ({
  anon_id: anonId,
  class_year: classYear,
  degree_level: 'bachelor',
  department: { department_id: `${anonId}-bolum`, name: department },
  expected_graduation_year: 2030 - classYear,
  experiences: [{ kind: 'internship', title: 'Yaz stajı', start_year: 2025, end_year: 2025 }],
  languages: [{ language_code: 'en', level: 'B2' }],
  profile_completeness: 4,
  skills: skills.map((name, i) => ({ skill_id: `${anonId}-${i}`, name, level: 3 })),
  university: { university_id: UNIVERSITY_ID, name: ORGS[UNIVERSITY_ID]!.name },
});
const DISCOVERY_RESULTS: DiscoveryProfileList = {
  below_threshold: false,
  items: [
    anonProfile('a7k2m9', 3, DISCOVERY_DEPARTMENT, ['Veri analizi', 'SQL', 'Sunum']),
    anonProfile('c4t8x1', 4, 'Bilgisayar Mühendisliği', ['Go', 'PostgreSQL']),
    anonProfile('p9r3v6', 2, 'İşletme', ['Pazarlama', 'Etkinlik yönetimi']),
  ],
};

/**
 * Yenilenmesi gereken ticari ileti izni (WEB-148, BE-271): bu oturum değerinde `listMyConsents` bir geçersiz, bir geçerli
 * izin döndürür. Metinleri tarayıcı okur; çağıran `page.route` ile verir (metin uydurma).
 */
export const CONSENT_RENEWAL_SESSION_VALUE = 'e2e-izin-yenileme';
const consentNotice = (id: string, purpose: string, title: string) =>
  ({
    ...LEGAL_PRIVACY_NOTICE,
    notice_version_id: `0190a000-0000-7000-8000-0000000000${id}`,
    kind: 'consent_text',
    purpose_code: purpose,
    collectable: true,
    scope_type: 'none',
    title,
    body_md: 'E2E sınama gövdesi, gerçek metin değildir.',
  }) as NoticeDTO;
export const CONSENT_RENEWAL_NOTICE = consentNotice(
  'f1',
  'marketing_email',
  'E2E kampanya e-postaları',
);
export const CONSENT_RENEWAL_NOTICES = [
  CONSENT_RENEWAL_NOTICE,
  consentNotice('f2', 'marketing_push', 'E2E kampanya bildirimleri'),
];
const CONSENTS_TO_RENEW: MyConsentsDTO = {
  current: [
    { purpose_code: 'marketing_email', state: 'granted', since: NOW, renewal_required: true },
    { purpose_code: 'marketing_push', state: 'granted', since: NOW, renewal_required: false },
  ],
  items: [],
};

export const TERMS_NOTICE_ID = '0190a000-0000-7000-8000-0000000000e2';

/** Kayıt formunun süzgeçsiz okuduğu metinler; yalnız görüntüde, `page.route` ile verilir (metin uydurma). */
export const REGISTRATION_NOTICES = [
  LEGAL_PRIVACY_NOTICE,
  {
    ...LEGAL_PRIVACY_NOTICE,
    notice_version_id: TERMS_NOTICE_ID,
    kind: 'terms_of_use',
    title: 'E2E koşulları',
    body_md: 'E2E sınama gövdesi, gerçek metin değildir.',
  },
] as NoticeDTO[];

/**
 * Kulübün Instagram bağlantısı (WEB-152): varsayılan bağlı değil; bağlı ve kopuk hâl oturum değeriyle seçilir (sayfa
 * sunucuda okunur). Hesap adı uydurma.
 */
export const INSTAGRAM_CONNECTED_SESSION_VALUE = 'e2e-instagram-bagli';
export const INSTAGRAM_BROKEN_SESSION_VALUE = 'e2e-instagram-kopuk';
/** Meta'nın veri silme onay kodu (Go biçimi: tiresiz UUIDv4; uydurma). */
export const INSTAGRAM_DELETION_CODE = '0190a0000000400080000000000000d1';
export const INSTAGRAM_USERNAME = 'e2e.kulup';
const INSTAGRAM_NONE: InstagramConnectionDTO = { available: true, status: 'none', reading: false };
export const INSTAGRAM_CONNECTED: InstagramConnectionDTO = {
  available: true,
  status: 'connected',
  reading: true,
  username: INSTAGRAM_USERNAME,
  connected_at: NOW,
  last_read_at: NOW,
};
const INSTAGRAM_BROKEN: InstagramConnectionDTO = {
  ...INSTAGRAM_CONNECTED,
  status: 'broken',
  reading: false,
  ended_at: NOW,
  ended_reason: 'expired',
};

/**
 * Kulüp üyeleri ve ada göre arama (WEB-190; BE-285 `queryOrgMembers`). Arama Go'daki gibi her kelimeyi katlanmış ad
 * soyadda arar ve taramayı `CLUB_MEMBER_SCAN`'lik partilerle yapar: seyrek eşleşmede sayfa boş gelir, `next_cursor`
 * taramayı sürdürür. `E2E_RATE_LIMITED_QUERY` 429 (+ Retry-After) döner.
 */
export const CLUB_MEMBERS: MemberDTO[] = [
  ['0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d41', 'Işıl', 'Çelik', 'club_admin'],
  ['0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d42', 'Deniz', 'Yılmaz', 'member'],
  ['0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7d43', 'Ece', 'Kaya', 'member'],
].map(([id, first, last, role]) => ({
  membership_id: id!,
  role: role as MemberDTO['role'],
  status: 'active',
  joined_at: '2026-09-01T10:00:00Z',
  user: { user_id: id!.replace(/d4/, 'd5'), first_name: first!, last_name: last! },
}));
const CLUB_MEMBER_SCAN = 2;
export const E2E_RATE_LIMITED_QUERY = 'hız sınırı';

function searchClubMembers({ q, cursor, status, role }: QueryOrgMembersInputBody) {
  const words = foldName(q).split(' ');
  const start = cursor ? Number(cursor.replace('e2e-uye-arama-', '')) : 0;
  const scanned = CLUB_MEMBERS.slice(start, start + CLUB_MEMBER_SCAN);
  const next = start + CLUB_MEMBER_SCAN;
  return {
    items: scanned.filter(
      (m) =>
        (!status || m.status === status) &&
        (!role || m.role === role) &&
        words.every((w) => foldName(`${m.user.first_name} ${m.user.last_name}`).includes(w)),
    ),
    ...(next < CLUB_MEMBERS.length ? { next_cursor: `e2e-uye-arama-${next}` } : {}),
  };
}

/** Etkinlik kayıtlarının durum sayıları (WEB-190; BE-284): süzgeçten bağımsız, 100'ü aşan toplam. */
export const REGISTRATION_STATUS_COUNTS: RegistrationStatusCountsDTO = {
  total: 1234,
  pending: 7,
  confirmed: 1180,
  waitlisted: 12,
  rejected: 5,
  cancelled: 20,
  checked_in: 10,
  no_show: 0,
  expired: 0,
  withdrawn: 0,
};

export const fixtureHandlers = [
  inquiryStatusHandler,
  http.get('*/api/v1/orgs/:orgId/*', mfaRequired),
  http.get('*/api/v1/admin/*', mfaRequired),
  // İzleme kayıtları (WEB-187): durumlu taklit, sabit şirketin kayıtları.
  ...pipelineHandlers({
    companyId: COMPANY_ID,
    me: ME,
    host: { org_id: CLUB_ID, kind: 'club', name: ORGS[CLUB_ID]!.name, slug: CLUB_SLUG },
    events: [EVENT, NEXT_EVENT],
  }),
  // İş birliği talepleri (WEB-189): varsayılan kapalı, `INQUIRIES_SESSION_VALUE` oturumunda açık.
  ...inquiryHandlers({
    company: { org_id: COMPANY_ID, ...ORGS[COMPANY_ID]! },
    club: { org_id: CLUB_ID, ...ORGS[CLUB_ID]! },
    university: { org_id: UNIVERSITY_ID, ...ORGS[UNIVERSITY_ID]! },
    events: [EVENT, NEXT_EVENT],
    acceptedEvent: SEED_EVENT,
  }),
  // Duyurular ve gönderimleri (WEB-196): şirkette ve kulüpte her durumdan biri.
  ...dispatchHandlers(
    [COMPANY_ID, CLUB_ID].map((id) => ({
      org_id: id,
      kind: ORGS[id]!.kind,
      name: ORGS[id]!.name,
      slug: ORGS[id]!.slug,
    })),
  ),
  http.get(`*/api/v1/orgs/${CLUB_ID}/members`, ({ request }) => {
    const status = new URL(request.url).searchParams.get('status');
    return HttpResponse.json({
      items: CLUB_MEMBERS.filter((m) => !status || m.status === status),
    });
  }),
  http.post<never, QueryOrgMembersInputBody>(
    `*/api/v1/orgs/${CLUB_ID}/members/search`,
    async ({ request }) => {
      const body = await request.json();
      if (body.q === E2E_RATE_LIMITED_QUERY) {
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:rate_limited',
            title: 'Too Many Requests',
            status: 429,
            code: 'rate_limited',
          },
          {
            status: 429,
            headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '30' },
          },
        );
      }
      return HttpResponse.json(searchClubMembers(body));
    },
  ),
  http.get(`*/api/v1/events/${EVENT_ID}/registrations`, () =>
    HttpResponse.json(
      getListEventRegistrationsResponseMock({ status_counts: REGISTRATION_STATUS_COUNTS }),
    ),
  ),
  // Vitrin sayacı (WEB-171, `getPublicSummary`): kararlı sayılar.
  http.get('*/api/v1/public/summary', () =>
    HttpResponse.json({
      upcoming_events: 21,
      koro_events: 9,
      imported_events: 12,
      clubs: 69,
      universities: 5,
    }),
  ),
  http.get(`*/api/v1/orgs/${CLUB_ID}/instagram-connection`, ({ request }) => {
    const cookie = request.headers.get('cookie') ?? '';
    if (cookie.includes(`=${INSTAGRAM_CONNECTED_SESSION_VALUE}`)) {
      return HttpResponse.json(INSTAGRAM_CONNECTED);
    }
    return HttpResponse.json(
      cookie.includes(`=${INSTAGRAM_BROKEN_SESSION_VALUE}`) ? INSTAGRAM_BROKEN : INSTAGRAM_NONE,
    );
  }),
  http.post(`*/api/v1/orgs/${CLUB_ID}/instagram-connection/authorize`, () =>
    HttpResponse.json({
      authorize_url: 'https://instagram.example.test/oauth/authorize?state=e2e',
      expires_at: NOW,
    }),
  ),
  http.post(`*/api/v1/orgs/${CLUB_ID}/instagram-connection`, () =>
    HttpResponse.json(INSTAGRAM_CONNECTED),
  ),
  http.delete(`*/api/v1/orgs/${CLUB_ID}/instagram-connection`, () =>
    HttpResponse.json({ access_revoked: false }),
  ),
  http.get(`*/api/v1/me/registrations/${REGISTRATION_ID}`, shotsOnly(SHOTS_REGISTRATION)),
  http.get('*/api/v1/me/edu-verification', shotsOnly(EDU_NONE)),
  http.get(
    '*/api/v1/me/contact-requests',
    shotsOnly({ items: [PENDING_REQUEST, ACCEPTED_REQUEST] }),
  ),
  http.get(`*/api/v1/orders/${COMPANY_ID}`, ({ request }) => {
    const cookie = request.headers.get('cookie');
    return cookie?.includes(`=${SHOTS_SESSION_VALUE}`) ||
      cookie?.includes(`=${SUSPENDED_COMPANY_SESSION_VALUE}`)
      ? HttpResponse.json(ORDER_TO_CONFIRM)
      : undefined;
  }),
  http.get('*/api/v1/me/consents', ({ request }) =>
    request.headers.get('cookie')?.includes(`=${CONSENT_RENEWAL_SESSION_VALUE}`)
      ? HttpResponse.json(CONSENTS_TO_RENEW)
      : undefined,
  ),
  http.get(`*/api/v1/orgs/${COMPANY_ID}/legal-parties`, shotsOnly(BUYER_PARTIES)),
  getGetMyTicketMockHandler(TICKET),
  getSearchDiscoveryMockHandler(DISCOVERY_RESULTS),
  getQuoteOrderMockHandler({
    orders: [CART_QUOTE],
    estimated_totals: [{ currency: 'TRY', payable_amount: 72_000 }],
  }),
  http.get('*/api/v1/me/memberships', () => HttpResponse.json(MY_MEMBERSHIPS)),
  // Toplanan etkinlikler (WEB-092): üniversite sayfası, ayrıntısı (WEB-099) ve kulüp önerileri sabit tek kayıt.
  http.get(`*/api/v1/imported-events/${IMPORTED_EVENT_ID}`, () =>
    HttpResponse.json(IMPORTED_EVENT),
  ),
  http.put('*/__fixtures/imported-events/:id/:state', ({ params: { id, state } }) => {
    if (
      typeof id !== 'string' ||
      (state !== 'published' && state !== 'cancelled' && state !== 'expired')
    ) {
      return new HttpResponse(null, { status: 400 });
    }
    importedEventStates.set(id, state);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('*/api/v1/imported-events/:id', ({ params: { id } }) => {
    if (typeof id !== 'string') return undefined;
    const state = importedEventStates.get(id);
    if (!state) return undefined;
    if (state === 'published') return HttpResponse.json({ ...IMPORTED_EVENT, id });
    const code = state === 'cancelled' ? 'ingest.source_cancelled' : 'ingest.not_found';
    return HttpResponse.json(
      { type: `urn:koro:problem:${code}`, title: code, status: 404, code },
      { status: 404, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }),
  http.get('*/api/v1/imported-events', ({ request }) => {
    const query = new URL(request.url).searchParams;
    const from = query.get('from');
    const to = query.get('to');
    const start = Date.parse(IMPORTED_EVENT.starts_at);
    const matches =
      query.get('university_id') === UNIVERSITY_ID &&
      (!from || Date.parse(from) <= start) &&
      (!to || start < Date.parse(to));
    return HttpResponse.json({ items: matches ? [IMPORTED_EVENT] : [] });
  }),
  http.get(`*/api/v1/orgs/${CLUB_ID}/imported-events`, () =>
    HttpResponse.json({
      items: [
        {
          ...IMPORTED_EVENT,
          club: { id: CLUB_ID, name: 'E2E Kulübü', slug: CLUB_SLUG },
          evidence: '5 Aralık 16.00 Robotik Atölyesi, Mühendislik Fakültesi B-204',
        },
      ],
    }),
  ),
  http.get('*/api/v1/me', ({ request }) => {
    const cookie = request.headers.get('cookie');
    const details = cookie?.includes(`=${SIGNUP_DETAILS_SESSION_VALUE}`) ?? false;
    if (!details && !cookie?.includes(`=${BIRTH_DATE_SESSION_VALUE}`)) return undefined;
    const { birth_date: _stored, ...me } = ME;
    return HttpResponse.json({
      ...me,
      birth_date_required: true,
      signup_details_unconfirmed: details,
      is_minor: true,
    });
  }),
  http.get('*/api/v1/me', ({ request }) =>
    request.headers.get('cookie')?.includes(`=${TERMS_SESSION_VALUE}`)
      ? HttpResponse.json({
          ...ME,
          terms: { acceptance_required: true, current_notice_version_id: TERMS_NOTICE_ID },
        })
      : undefined,
  ),
  http.get('*/api/v1/me', ({ request }) => {
    const session = /__Host-koro_session=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
    const phone = PHONE_STATES[session as keyof typeof PHONE_STATES];
    if (!phone) return undefined;
    return HttpResponse.json({
      ...ME,
      mfa_enabled: false,
      mfa_required_by_role: false,
      platform_roles: [],
      memberships: [],
      phone: { ...ME.phone, ...phone },
    });
  }),
  http.get('*/api/v1/notices/current', ({ request }) => {
    const kind = new URL(request.url).searchParams.get('kind');
    if (kind === 'privacy_notice') return HttpResponse.json({ items: [LEGAL_PRIVACY_NOTICE] });
    if (kind === 'terms_of_use') return HttpResponse.json({ items: [] });
    return undefined;
  }),
  getGetMyWebPushConfigMockHandler({ enabled: true, vapid_public_key: VAPID_PUBLIC_KEY }),
  getVerifyPasswordResetSmsCodeMockHandler(RESET_GRANT),
  ...REPORT_PATHS.map((path) =>
    http.post(path, () =>
      HttpResponse.json({ report_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c0d' }, { status: 201 }),
    ),
  ),
  getListMyConversationsMockHandler({
    items: [{ ...STUDENT_CONVERSATION, last_message: conversationMessages('student')[0] }],
  }),
  getGetMyConversationMockHandler(STUDENT_CONVERSATION),
  getListMyConversationMessagesMockHandler({ items: conversationMessages('student') }),
  getListOrgConversationsMockHandler({
    items: [{ ...COMPANY_CONVERSATION, last_message: conversationMessages('company')[0] }],
  }),
  getGetOrgConversationMockHandler(COMPANY_CONVERSATION),
  getListOrgConversationMessagesMockHandler({ items: conversationMessages('company') }),
  getListMyContactRequestsMockHandler(({ request }) => ({
    items: [
      new URL(request.url).searchParams.get('status') === 'pending'
        ? PENDING_REQUEST
        : ACCEPTED_REQUEST,
    ],
    next_cursor: undefined,
  })),
  getListMyRegistrationsMockHandler({ items: [MY_REGISTRATION], next_cursor: undefined }),
  getGetMyPrivacyMockHandler({
    discoverable: false,
    show_contact_on_grant: false,
    show_clubs_on_grant: true,
    recommendation_choice: 'default',
    activity_ranking_choice: 'disabled',
  }),
  // Sabit talep kabul edilmiş (konuşmaya yönlenir); başka kimlik bekleyen talep (rota envanteri yanıt formunu tarar).
  getGetMyContactRequestMockHandler(({ params }) =>
    params.requestId === CONTACT_REQUEST_ID
      ? ACCEPTED_REQUEST
      : { ...PENDING_REQUEST, request_id: params.requestId },
  ),
  http.get(`*/api/v1/admin/reports/${INTERESTED_REPORT_ID}`, () =>
    HttpResponse.json(
      {
        type: 'urn:koro:problem:forbidden',
        title: 'Forbidden',
        status: 403,
        code: 'forbidden',
      },
      { status: 403, headers: { 'Content-Type': 'application/problem+json' } },
    ),
  ),
  getAdminListReportsMockHandler(({ request }) => {
    const target = new URL(request.url).searchParams.get('target_type');
    return {
      items: REPORT_QUEUE.filter((r) => !target || r.target_type === target),
      club_inquiries_enabled: inquiriesOpenIn(request),
    };
  }),
  getAdminGetReportMockHandler(({ params }) =>
    params.reportId === ORG_REPORT_ID
      ? ORG_REPORT
      : params.reportId === POST_REPORT_ID
        ? POST_REPORT
        : MESSAGE_REPORT,
  ),
  getAdminGetReportedMessagesMockHandler(REPORTED_MESSAGES),
  http.get('*/api/v1/admin/users/:userId', ({ params }) => {
    const steps = ADMIN_USER_STEPS[params.userId as keyof typeof ADMIN_USER_STEPS];
    return steps
      ? HttpResponse.json(
          getAdminGetUserResponseMock({
            user_id: String(params.userId),
            status: 'active',
            suspended_at: undefined,
            platform_roles: [],
            memberships: [],
            pending_action: undefined,
            pending_actions: [],
            ...steps,
          }),
        )
      : undefined;
  }),
  getListMySessionsMockHandler(({ request }) => ({
    items: hasSession(request, SINGLE_SESSION_VALUE) ? MY_SESSIONS.slice(0, 1) : MY_SESSIONS,
    next_cursor: undefined,
  })),
  getGetMeMockHandler(({ request }) => {
    const cookie = request.headers.get('cookie');
    if (cookie?.includes(`=${PLAIN_SESSION_VALUE}`))
      return { ...ME, platform_roles: [], mfa_required_by_role: false };
    if (cookie?.includes(`=${DPO_SESSION_VALUE}`)) return { ...ME, platform_roles: ['dpo'] };
    if (hasSession(request, MFA_SETUP_SESSION_VALUE)) return { ...ME, mfa_enabled: false };
    return ME;
  }),
  // Vergi kimliği incelemesi (WEB-091): karar uçları `If-Match` ister → okuma ETag'li.
  http.get(`*/api/v1/orgs/${TAX_REVIEW_COMPANY_ID}`, () =>
    HttpResponse.json(TAX_REVIEW_COMPANY, { headers: { ETag: TAX_REVIEW_ETAG } }),
  ),
  http.get(`*/api/v1/orgs/${PENDING_COMPANY_ID}`, () =>
    HttpResponse.json(PENDING_COMPANY_DETAIL, { headers: { ETag: '"basvuru-1"' } }),
  ),
  http.get('*/api/v1/admin/orgs', ({ request }) => {
    const query = new URL(request.url).searchParams;
    if (query.get('tax_id_review') === 'true') {
      return HttpResponse.json({ items: [TAX_REVIEW_ROW] });
    }
    if (query.get('status') === 'pending_review') {
      return HttpResponse.json({ items: [PENDING_COMPANY_ROW] });
    }
    return undefined;
  }),
  http.get(`*/api/v1/orgs/${COMPANY_ID}`, ({ request }) =>
    request.headers.get('cookie')?.includes(`=${SUSPENDED_COMPANY_SESSION_VALUE}`)
      ? HttpResponse.json({
          ...org(COMPANY_ID),
          company: { domain_verified: true, tax_id_valid: true },
          status: 'suspended',
          suspended_at: NOW,
          suspension_reason: 'Duyurularda izinsiz kullanılan görseller kaldırılmalı.',
        } satisfies OrgPublicDTO)
      : undefined,
  ),
  // Davet özeti (BE-241, WEB-129): yalnız oturumlu `/davet` okur.
  getPreviewOrgInvitationMockHandler({
    org: { org_id: COMPANY_ID, kind: 'company', name: ORGS[COMPANY_ID]!.name },
    role: 'company_admin',
    expires_at: '2026-11-09T10:00:00Z',
  }),
  getGetOrgMockHandler(({ params }) => org(String(params.orgId))),
  getGetOrgBySlugMockHandler(({ params }) => {
    const entry = Object.entries(ORGS).find(([, o]) => o.slug === params.slug);
    return org(entry ? entry[0] : CLUB_ID);
  }),
  getGetEventMockHandler(({ params }) => {
    if (params.eventId === MEMBERS_EVENT_ID) return MEMBERS_EVENT;
    return [NEXT_EVENT, CLUB_NEXT_EVENT].find((e) => e.event_id === params.eventId) ?? EVENT;
  }),
  getGetEventFormMockHandler(EVENT_FORM),
  // Yasal taraf (WEB-059): şirket paneli yalnız alıcı tarafını, satıcı panelleri alacaklı tarafını çizer.
  getGetOrgLegalPartyMockHandler(({ params }) =>
    getGetOrgLegalPartyResponseMock({
      party_id: String(params.partyId),
      org_id: String(params.orgId),
      kind: ORGS[String(params.orgId)]?.kind === 'company' ? 'buyer_company' : 'payee',
    }),
  ),
  getGetAdminStatsMockHandler(ADMIN_STATS),
  // WEB-086 (BE-196): kuyruk kartı her platform rolüne kendi ucundan; sayılar özetinkilerle aynı.
  getGetAdminQueuesMockHandler(ADMIN_STATS.queues),
  getAdminGetIngestSummaryMockHandler(INGEST_SUMMARY),
  getAdminListSocialOptOutsMockHandler(SOCIAL_OPT_OUTS),
  getAdminListIngestSourcesMockHandler(({ request }) => matchSources(request)),
  getAdminGetProductMetricsMockHandler(({ request }) => productMetrics(request)),
  getAdminQueryAuditEventsMockHandler({
    items: [
      {
        event_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f91',
        action: 'identity.session.create',
        actor: { display: 'Özet Test Kullanıcısı' },
        occurred_at: NOW,
        outcome: 'success',
        resource_type: 'platform_role_assignment',
      },
      {
        event_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f92',
        action: 'future.unknown',
        actor: {},
        occurred_at: NOW,
        outcome: 'success',
        resource_type: 'future_type',
      },
    ],
  }),
  getGetClubStatsMockHandler(({ request }) =>
    new URL(request.url).searchParams.get('from') === CLUB_MONTH.from
      ? CLUB_MONTH_STATS
      : CLUB_STATS,
  ),
  getGetClubRegistrationTrendMockHandler(CLUB_TREND),
  getGetCompanyStatsMockHandler(COMPANY_STATS),
  getGetOrgHomeSummaryMockHandler(({ params }) =>
    String(params.orgId) === COMPANY_ID
      ? COMPANY_HOME
      : String(params.orgId) === CLUB_ID
        ? CLUB_HOME
        : getGetOrgHomeSummaryResponseMock(),
  ),
  getGetUniversityStatsMockHandler(UNIVERSITY_STATS),
  getListEventsMockHandler(({ request }) => eventCards(request)),
  getListClubsMockHandler(({ request }) => byListQuery(CLUB_CARDS, request)),
  getListCompaniesMockHandler(({ request }) => byListQuery(COMPANY_CARDS, request)),
  getListCompanySectorsMockHandler({ items: COMPANY_SECTORS }),
  getSearchOrgsMockHandler(({ request }) => byListQuery(SEARCHED_COMPANY_CARDS, request)),
  getAdminListClubClaimsMockHandler(({ request }) => clubClaims(request)),
  getListUniversitiesMockHandler(({ request }) => ({
    items:
      new URL(request.url).searchParams.get('q') === UNIVERSITY_NO_MATCH ? [] : [UNIVERSITY_RECORD],
    next_cursor: undefined,
  })),
  getGetUniversityMockHandler(UNIVERSITY_DETAIL),
  getListDepartmentsMockHandler(UNIVERSITY_DEPARTMENTS),
  getListMyRecommendationsMockHandler(RECOMMENDATIONS),
  getGetFeedMockHandler(({ request }) => {
    const query = new URL(request.url).searchParams;
    if (query.getAll('kind').join(',') !== 'opportunity_call') return getGetFeedResponseMock();
    return {
      items: [OPPORTUNITY_POST],
      next_cursor: query.get('cursor') ? undefined : FEED_KIND_CURSOR,
    };
  }),
  getGetClubMockHandler(({ params }) =>
    getGetClubResponseMock({
      club_id: String(params.clubId),
      org: org(String(params.clubId)),
      category: 'technology',
      join_policy: 'open',
      member_count: 42,
      membership_private: false,
      claim_status: params.clubId === UNCLAIMED_CLUB_ID ? 'unclaimed' : 'claimed',
      founded_year: 2015,
      social_links: { instagram: 'https://instagram.com/e2ekulup' },
    }),
  ),
  // WEB-089 (BE-204, BE-205).
  getGetMyStudentProfileMockHandler(() => ({
    ...getGetMyStudentProfileResponseMock(),
    interests: [],
  })),
  getGetMyNotificationPreferencesMockHandler(NOTIFICATION_PREFERENCES),
  getListMyNotificationsMockHandler(() => {
    const list = getListMyNotificationsResponseMock();
    return {
      ...list,
      items: [
        {
          notification_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c89',
          kind: 'identity.security_password_changed',
          title: SECURITY_NOTIFICATION_TITLE,
          body: 'Hesabının parolası değiştirildi. Bu sen değilsen hemen parolanı sıfırla.',
          link_path: '/me/security',
          created_at: NOW,
        },
        ...list.items.slice(0, 3),
      ],
    };
  }),
];
