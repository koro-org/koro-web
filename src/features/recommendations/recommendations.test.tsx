// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListMyRecommendationsMockHandler } from '@/lib/api/generated/endpoints/recommend/recommend.msw';
import type { ClubCardDTO, EventCardDTO, RecommendationsDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { publicEvent } from '@/test/fixtures/public';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { eventReason, toRecommendationsView } = await import('./view');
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

const on = (over: Partial<RecommendationsDTO> = {}): RecommendationsDTO => ({
  enabled: true,
  choice: 'default',
  events: [{ event: event(), reasons: ['followed_org', 'starting_soon'] }],
  clubs: [{ club, reasons: ['popular_in_department', 'popular_in_university'] }],
  opportunities: [],
  ...over,
});

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
}

beforeEach(() => {
  incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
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

  it('kapalı öneriler: tercih default ise teklif, disabled ise "kapattın"; yayımlanmamış etkinlik düşer', () => {
    expect(toRecommendationsView({ ...on(), enabled: false, events: [], clubs: [] })).toEqual({
      enabled: false,
      offerToEnable: true,
    });
    expect(
      toRecommendationsView({ ...on(), enabled: false, choice: 'disabled', events: [], clubs: [] }),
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

  it('öneri yoksa boş durum', async () => {
    await draw(<ForYouSection view={{ enabled: true, events: [], clubs: [] }} />);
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
