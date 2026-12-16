// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListMyRecommendationsMockHandler } from '@/lib/api/generated/endpoints/recommend/recommend.msw';
import {
  getGetMyStudentProfileMockHandler,
  getGetMyStudentProfileResponseMock,
} from '@/lib/api/generated/endpoints/students/students.msw';
import type { ClubCardDTO, EventCardDTO, RecommendationsDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { publicEvent, publicPost } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { eventReason, opportunityReason, toRecommendationsView } = await import('./view');
const { loadRecommendations, RECOMMENDATION_LIMIT } = await import('./server/load');
const { ForYou, ForYouSection } = await import('./components/for-you');

const T = tr.recommendations;
const R = T.reasons;
const URL_PATH = '/api/v1/me/recommendations';

const event = (over: Partial<EventCardDTO> = {}): EventCardDTO =>
  ({ ...publicEvent(), ...over }) as EventCardDTO;

const club: ClubCardDTO = {
  club_id: '0192f0a4-1111-7000-8000-000000000009',
  name: 'Satranç Kulübü',
  slug: 'satranc',
  university_id: '0192f0a4-1111-7000-8000-00000000000a',
  category: 'hobby',
  join_policy: 'open',
  claim_status: 'claimed',
  membership_private: false,
  member_count: 42,
  logo_public_url: undefined,
} as ClubCardDTO;

const OPPORTUNITY_ID = '0192f0a4-2222-7000-8000-0000000000f1';
const call = (over: Parameters<typeof publicPost>[0] = {}) =>
  publicPost({
    post_id: OPPORTUNITY_ID,
    kind: 'opportunity_call',
    title: 'Yaz stajı başvuruları',
    commercial_label: true,
    opportunity: {
      type: 'internship',
      apply_via: 'contact_request',
      deadline: '2027-03-05',
      eligible_years: [3, 4],
    },
    viewer: { liked: false, saved: false, following_author: false },
    ...over,
  });

const on = (over: Partial<RecommendationsDTO> = {}): RecommendationsDTO => ({
  enabled: true,
  choice: 'default',
  events: [{ event: event(), reasons: ['followed_org', 'starting_soon'] }],
  clubs: [{ club, reasons: ['popular_in_department', 'popular_in_university'] }],
  opportunities: [{ post: call(), reasons: ['eligible_year', 'deadline_soon'] }],
  ...over,
});

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
}

const profileWith = (interests: string[]) =>
  getGetMyStudentProfileMockHandler({
    ...getGetMyStudentProfileResponseMock(),
    interests: interests as never,
  });

beforeEach(() => {
  incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
  server.use(profileWith(['technology']));
});

describe('öneri gerekçesi (reasons[0] rozeti)', () => {
  it('followed_org düzenleyenin türüne göre; starting_soon yalnız ek rozet', () => {
    expect(eventReason({ event: event(), reasons: ['followed_org', 'starting_soon'] })).toEqual({
      reason: 'followedClub',
      startingSoon: true,
    });
    const uniEvent = event({ org: { ...event().org, kind: 'university' } });
    expect(eventReason({ event: uniEvent, reasons: ['followed_org'] })).toEqual({
      reason: 'followedOrg',
      startingSoon: false,
    });
    expect(eventReason({ event: event(), reasons: ['popular'] }).reason).toBe('popular');
    // Sözleşme "tek başına gelmez" der; gelirse asıl rozet olur, ikinci kez yazılmaz.
    expect(eventReason({ event: event(), reasons: ['starting_soon'] })).toEqual({
      reason: 'startingSoon',
      startingSoon: false,
    });
  });

  it('fırsat: deadline_soon yalnız ek rozet; followed_org/attended_organiser yazarın türüne göre', () => {
    expect(
      opportunityReason({ post: call(), reasons: ['eligible_year', 'deadline_soon'] }),
    ).toEqual({ reason: 'eligibleYear', deadlineSoon: true });
    const company = call({ author: { ...call().author, kind: 'company' } });
    expect(opportunityReason({ post: company, reasons: ['followed_org'] }).reason).toBe(
      'followedOrg',
    );
    expect(opportunityReason({ post: call(), reasons: ['followed_org'] }).reason).toBe(
      'followedClub',
    );
    expect(opportunityReason({ post: company, reasons: ['attended_organiser'] }).reason).toBe(
      'attendedOrganiserOrg',
    );
    expect(opportunityReason({ post: call(), reasons: ['attended_organiser'] }).reason).toBe(
      'attendedOrganiser',
    );
    expect(opportunityReason({ post: call(), reasons: ['same_university'] }).reason).toBe(
      'sameUniversity',
    );
    expect(opportunityReason({ post: call(), reasons: ['popular'] }).reason).toBe('popular');
    expect(opportunityReason({ post: call(), reasons: ['deadline_soon'] })).toEqual({
      reason: 'deadlineSoon',
      deadlineSoon: false,
    });
  });

  it('matches_interest üç türde de "İlgi alanına uygun" (BE-204)', () => {
    expect(eventReason({ event: event(), reasons: ['matches_interest', 'starting_soon'] })).toEqual(
      { reason: 'matchesInterest', startingSoon: true },
    );
    expect(opportunityReason({ post: call(), reasons: ['matches_interest'] }).reason).toBe(
      'matchesInterest',
    );
    const view = toRecommendationsView(on({ clubs: [{ club, reasons: ['matches_interest'] }] }));
    expect(view.enabled && view.clubs.map((c) => c.reason)).toEqual(['matchesInterest']);
    expect(R.matchesInterest).toBe('İlgi alanına uygun');
  });

  it('ilgi alanı bağlantısı yalnız profil okunmuş ve ilgi alanı boşken', () => {
    const suggest = (interests: readonly string[] | null) => {
      const view = toRecommendationsView(on(), undefined, interests);
      return view.enabled && view.suggestInterests;
    };
    expect(suggest([])).toBe(true);
    expect(suggest(['technology'])).toBe(false);
    expect(suggest(null)).toBe(false);
    expect(suggest(undefined as never)).toBe(false);
  });

  it('fırsat listesine yalnız fırsat çağrısı girer', () => {
    const view = toRecommendationsView(
      on({
        opportunities: [
          { post: call({ kind: 'text' }), reasons: ['popular'] },
          { post: call(), reasons: ['popular'] },
        ],
      }),
    );
    expect(view.enabled && view.opportunities.map((o) => o.post.post_id)).toEqual([OPPORTUNITY_ID]);
  });

  it('kapalı öneriler: tercih default ise teklif, disabled ise "kapattın"; yayımlanmamış etkinlik düşer', () => {
    expect(
      toRecommendationsView({ ...on(), enabled: false, events: [], clubs: [], opportunities: [] }),
    ).toEqual({
      enabled: false,
      offerToEnable: true,
    });
    expect(
      toRecommendationsView({
        ...on(),
        enabled: false,
        choice: 'disabled',
        events: [],
        clubs: [],
        opportunities: [],
      }),
    ).toEqual({ enabled: false, offerToEnable: false });
    const view = toRecommendationsView(
      on({
        events: [
          { event: event({ status: 'draft' }), reasons: ['popular'] },
          { event: event(), reasons: ['attended_category'] },
        ],
      }),
    );
    expect(view.enabled && view.events.map((e) => e.reason)).toEqual(['attendedCategory']);
    expect(view.enabled && view.clubs.map((c) => c.reason)).toEqual(['popularInDepartment']);
  });
});

describe('loadRecommendations', () => {
  it('oturum cookie’siyle ve limitle okur', async () => {
    let seen: { cookie: string | null; limit: string | null } | undefined;
    server.use(
      getListMyRecommendationsMockHandler(({ request }) => {
        seen = {
          cookie: request.headers.get('cookie'),
          limit: new URL(request.url).searchParams.get('limit'),
        };
        return on();
      }),
    );
    const view = await loadRecommendations();
    expect(view?.enabled).toBe(true);
    expect(seen).toEqual({
      cookie: '__Host-koro_session=tok',
      limit: String(RECOMMENDATION_LIMIT),
    });
  });

  it('Go 403 (doğrulanmamış öğrenci) ya da başka hata → bölüm gizlenir', async () => {
    server.use(problem('get', URL_PATH, { status: 403, code: 'students.verification_required' }));
    expect(await loadRecommendations()).toBeNull();
    server.use(problem('get', URL_PATH, { status: 503, code: 'unavailable' }));
    expect(await loadRecommendations()).toBeNull();
    const { container } = await draw(<ForYou />);
    expect(container.innerHTML).toBe('');
  });
});

describe('"Senin için" bölümü', () => {
  it('etkinlik ve kulüp kartları, gerekçe rozetleri; sayı yok', async () => {
    server.use(getListMyRecommendationsMockHandler(on()));
    await draw(<ForYou />);
    const region = screen.getByRole('region', { name: T.title });
    const events = within(region).getByRole('region', { name: T.eventsTitle });
    expect(within(events).getByRole('heading', { level: 4, name: 'Go atölyesi' })).toBeTruthy();
    expect(within(events).getByText(R.followedClub)).toBeTruthy();
    expect(within(events).getByText(R.startingSoon)).toBeTruthy();
    const clubs = within(region).getByRole('region', { name: T.clubsTitle });
    expect(within(clubs).getByRole('link', { name: 'Satranç Kulübü' })).toBeTruthy();
    expect(within(clubs).getByText(R.popularInDepartment)).toBeTruthy();
    expect(within(clubs).queryByText(R.popularInUniversity)).toBeNull();
  });

  it('fırsat çağrıları akıştaki gönderi kartıyla: başlık bağlantısı, Tanıtım, gerekçe + ek rozet, okur eylemleri', async () => {
    server.use(getListMyRecommendationsMockHandler(on()));
    await draw(<ForYou />);
    const region = screen.getByRole('region', { name: T.title });
    const calls = within(region).getByRole('region', { name: T.opportunitiesTitle });
    const heading = within(calls).getByRole('heading', { level: 4, name: 'Yaz stajı başvuruları' });
    expect(within(heading).getByRole('link').getAttribute('href')).toBe(
      `/gonderiler/${OPPORTUNITY_ID}`,
    );
    expect(within(calls).getByText(tr.feed.commercial)).toBeTruthy();
    expect(within(calls).getByText(R.eligibleYear)).toBeTruthy();
    expect(within(calls).getByText(R.deadlineSoon)).toBeTruthy();
    expect(within(calls).getByRole('button', { name: tr.feed.saveToList })).toBeTruthy();
    expect(within(calls).getByRole('button', { name: tr.feed.like })).toBeTruthy();
  });

  it('ilgi alanı boşsa profildeki ilgi alanlarına bağlantı; doluysa yok', async () => {
    server.use(getListMyRecommendationsMockHandler(on()), profileWith([]));
    const { unmount } = await draw(<ForYou />);
    const region = screen.getByRole('region', { name: T.title });
    expect(within(region).getByRole('link', { name: T.interestsLink }).getAttribute('href')).toBe(
      '/profil#ilgi-alanlari',
    );
    unmount();
    server.use(profileWith(['arts']));
    await draw(<ForYou />);
    expect(screen.queryByRole('link', { name: T.interestsLink })).toBeNull();
  });

  it('profil okunamazsa öneriler yine görünür, bağlantı yok', async () => {
    server.use(
      getListMyRecommendationsMockHandler(on()),
      problem('get', '/api/v1/me/student-profile', { status: 503, code: 'unavailable' }),
    );
    await draw(<ForYou />);
    expect(screen.getByRole('region', { name: T.eventsTitle })).toBeTruthy();
    expect(screen.queryByRole('link', { name: T.interestsLink })).toBeNull();
  });

  it('kulüp kartında "İlgi alanına uygun" rozeti', async () => {
    server.use(
      getListMyRecommendationsMockHandler(on({ clubs: [{ club, reasons: ['matches_interest'] }] })),
    );
    await draw(<ForYou />);
    const clubs = screen.getByRole('region', { name: T.clubsTitle });
    expect(within(clubs).getByText(R.matchesInterest)).toBeTruthy();
  });

  it('öneri yoksa boş durum', async () => {
    await draw(
      <ForYouSection
        view={{ enabled: true, events: [], clubs: [], opportunities: [], suggestInterests: false }}
      />,
    );
    expect(screen.getByText(T.empty)).toBeTruthy();
  });

  it('kapalı: "kapattın" ya da reşit olmayanda "açmak ister misin?" + gizlilik ayarına bağlantı', async () => {
    const { unmount } = await draw(
      <ForYouSection view={{ enabled: false, offerToEnable: false }} />,
    );
    expect(screen.getByText(T.offTitle)).toBeTruthy();
    expect(screen.getByRole('link', { name: T.settingsLink }).getAttribute('href')).toBe(
      '/ayarlar/gizlilik',
    );
    unmount();
    await draw(<ForYouSection view={{ enabled: false, offerToEnable: true }} />);
    expect(screen.getByText(T.offerTitle)).toBeTruthy();
    expect(screen.queryByRole('region', { name: T.eventsTitle })).toBeNull();
  });
});
