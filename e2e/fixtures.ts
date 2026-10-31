import { faker } from '@faker-js/faker';

import {
  getGetClubMockHandler,
  getGetClubResponseMock,
  getListClubsMockHandler,
} from '@/lib/api/generated/endpoints/directory/directory.msw';
import {
  getGetEventMockHandler,
  getGetEventResponseMock,
  getListEventsMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import {
  getGetMeMockHandler,
  getGetMeResponseMock,
} from '@/lib/api/generated/endpoints/identity/identity.msw';
import {
  getGetMyConversationMockHandler,
  getGetOrgConversationMockHandler,
  getListMyConversationMessagesMockHandler,
  getListMyConversationsMockHandler,
  getListOrgConversationMessagesMockHandler,
  getListOrgConversationsMockHandler,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import type { ConversationDTO, MessageDTO } from '@/lib/api/generated/model';
import {
  getGetOrgBySlugMockHandler,
  getGetOrgMockHandler,
  getGetOrgResponseMock,
} from '@/lib/api/generated/endpoints/orgs/orgs.msw';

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
export const CLUB_SLUG = 'e2e-kulup';
export const EVENT_SLUG = 'bahar-kariyer-gunu';

const NOW = '2026-11-02T10:00:00Z';

// Sabit yanıtların belirtilmeyen alanları da her koşuda aynı olsun.
faker.seed(20261102);

const ME = getGetMeResponseMock({
  user_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c09',
  first_name: 'Deniz',
  last_name: 'Yılmaz',
  email: 'deniz@ornek.edu.tr',
  email_verified_at: NOW,
  is_minor: false,
  locale: 'tr-TR',
  mfa_enabled: true,
  signup_persona: 'student',
  capabilities: [],
  memberships: [
    { org_id: CLUB_ID, org_kind: 'club', role: 'club_admin' },
    { org_id: COMPANY_ID, org_kind: 'company', role: 'company_owner' },
  ],
  platform_roles: ['platform_admin'],
  student: { status: 'verified', university_id: UNIVERSITY_ID },
  terms: { acceptance_required: false, accepted_at: NOW, current_version: '1' },
});

const ORGS: Record<
  string,
  { kind: 'club' | 'company' | 'university'; name: string; slug: string }
> = {
  [CLUB_ID]: { kind: 'club', name: 'Robotik Kulübü', slug: CLUB_SLUG },
  [COMPANY_ID]: { kind: 'company', name: 'Örnek Teknoloji A.Ş.', slug: 'ornek-teknoloji' },
  [UNIVERSITY_ID]: { kind: 'university', name: 'Örnek Üniversitesi', slug: 'ornek-universitesi' },
};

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

const EVENT = getGetEventResponseMock({
  event_id: EVENT_ID,
  slug: EVENT_SLUG,
  title: 'Bahar Kariyer Günü',
  summary: 'Şirketlerle tanışma ve kısa sunumlar.',
  visibility: 'public',
  status: 'published',
  format: 'in_person',
  starts_at: '2026-12-10T09:00:00Z',
  ends_at: '2026-12-10T15:00:00Z',
  display_timezone: 'Europe/Istanbul',
  location_name: 'Kongre Merkezi',
  city: 'İstanbul',
  requires_registration: true,
  cover_public_url: undefined,
  cover_url: undefined,
  online_url: undefined,
  org: { org_id: CLUB_ID, kind: 'club', slug: CLUB_SLUG, name: ORGS[CLUB_ID]!.name },
});

/** Ana sayfa ve listeler (WEB-050): yaklaşan public etkinlik + kulüp kartı sabit (kart alanları rastgele kalmasın). */
const EVENT_CARDS = { items: [EVENT], next_cursor: undefined };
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
 * Konuşma (WEB-047): açık, öğrenci görünümünde şirket adı, şirket görünümünde öğrenci kimliği; mesajlarda uzun
 * kırılmaz kelime ve satır sonu (360 px'de taşmamalı) ile U+202E taşıyan eski bir metin (gösterimde etkisiz).
 */
const STUDENT_ID = ME.user_id;
const CONVERSATION: ConversationDTO = {
  conversation_id: CONVERSATION_ID,
  contact_request_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7c07',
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
    slug: 'ornek-teknoloji',
  },
};
const COMPANY_CONVERSATION: ConversationDTO = { ...CONVERSATION, student_user_id: STUDENT_ID };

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

export const fixtureHandlers = [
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
  getGetMeMockHandler(ME),
  getGetOrgMockHandler(({ params }) => org(String(params.orgId))),
  getGetOrgBySlugMockHandler(({ params }) => {
    const entry = Object.entries(ORGS).find(([, o]) => o.slug === params.slug);
    return org(entry ? entry[0] : CLUB_ID);
  }),
  getGetEventMockHandler(EVENT),
  getListEventsMockHandler(EVENT_CARDS),
  getListClubsMockHandler(CLUB_CARDS),
  getGetClubMockHandler(({ params }) =>
    getGetClubResponseMock({
      club_id: String(params.clubId),
      org: org(String(params.clubId)),
      category: 'technology',
      join_policy: 'open',
      member_count: 42,
      membership_private: false,
      claim_status: 'claimed',
      founded_year: 2015,
      social_links: { instagram: 'https://instagram.com/e2ekulup' },
    }),
  ),
];
