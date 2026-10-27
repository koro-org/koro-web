import { getGetClubResponseMock } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getGetEventResponseMock } from '@/lib/api/generated/endpoints/events/events.msw';
import { getGetPostResponseMock } from '@/lib/api/generated/endpoints/feed/feed.msw';
import { getGetOrgBySlugResponseMock } from '@/lib/api/generated/endpoints/orgs/orgs.msw';

/**
 * Test verisi: Orval'ın faker üreticileri + testin dayandığı alanlar sabit. Rastgele kalan isteğe bağlı alanlar
 * testin sonucunu değiştirmemeli.
 */
export const EVENT_ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
export const CLUB_ORG_ID = '0192f0a4-1111-7000-8000-000000000001';
export const POST_ID = '0192f0a4-2222-7000-8000-000000000002';

export function publicEvent(over: Parameters<typeof getGetEventResponseMock>[0] = {}) {
  return getGetEventResponseMock({
    event_id: EVENT_ID,
    slug: 'go-atolyesi',
    title: 'Go atölyesi',
    summary: 'Go ile servis yazımı',
    visibility: 'public',
    status: 'published',
    format: 'hybrid',
    display_timezone: 'Europe/Istanbul',
    starts_at: '2027-03-10T15:00:00Z',
    ends_at: '2027-03-10T18:00:00Z',
    org: { org_id: CLUB_ORG_ID, kind: 'club', name: 'ODTÜ Robotik', slug: 'odtu-robotik' },
    requires_registration: true,
    registration_mode: 'auto',
    location_name: 'Kültür Merkezi',
    address: 'Üniversiteler Mah.',
    city: 'Ankara',
    cancel_reason: undefined,
    description_json: { type: 'doc', content: [] },
    ...over,
  });
}

export function publicOrg(over: Parameters<typeof getGetOrgBySlugResponseMock>[0] = {}) {
  return getGetOrgBySlugResponseMock({
    org_id: CLUB_ORG_ID,
    kind: 'club',
    name: 'ODTÜ Robotik',
    slug: 'odtu-robotik',
    status: 'active',
    verified: true,
    description: 'Robot yapan öğrenciler.',
    website_url: 'https://robotik.example',
    logo_url: 'https://s3.example/logo?X-Amz-Signature=abc',
    follower_count: null,
    city: 'Ankara',
    company: undefined,
    ...over,
  });
}

export function publicClub(over: Parameters<typeof getGetClubResponseMock>[0] = {}) {
  return getGetClubResponseMock({
    club_id: CLUB_ORG_ID,
    org: publicOrg(),
    university: {
      university_id: 'u1',
      org_id: 'u-org',
      name: 'Orta Doğu Teknik Üniversitesi',
      short_name: 'ODTÜ',
      city: 'Ankara',
    },
    category: 'technology',
    join_policy: 'approval',
    claim_status: 'claimed',
    membership_private: false,
    member_count: 42,
    social_links: { instagram: 'https://instagram.com/robotik', x: 'javascript:alert(1)' },
    founded_year: 2004,
    ...over,
  });
}

/** Anonim okumada görünen (public, ticari olmayan) metin gönderisi; `viewer` yok (oturumsuz okur). */
export function publicPost(over: Parameters<typeof getGetPostResponseMock>[0] = {}) {
  return getGetPostResponseMock({
    post_id: POST_ID,
    kind: 'text',
    title: 'Bahar şenliği başvuruları açıldı',
    body_json: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Stant için son gün cuma.' }] },
      ],
    },
    author: {
      org_id: CLUB_ORG_ID,
      kind: 'club',
      name: 'ODTÜ Robotik',
      slug: 'odtu-robotik',
      verified: true,
      logo_url: undefined,
    },
    media: [],
    commercial_label: false,
    like_count: 3,
    published_at: '2027-03-01T09:00:00Z',
    edited_at: undefined,
    event: undefined,
    opportunity: undefined,
    viewer: undefined,
    ...over,
  });
}
