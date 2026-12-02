// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getGetClubMockHandler } from '@/lib/api/generated/endpoints/directory/directory.msw';
import { getListEventsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getListPostsMockHandler } from '@/lib/api/generated/endpoints/feed/feed.msw';
import { getGetOrgBySlugMockHandler } from '@/lib/api/generated/endpoints/orgs/orgs.msw';
import tr from '@/messages/tr.json';
import {
  CLUB_ORG_ID,
  publicClub,
  publicEvent,
  publicOrg,
  publicPost,
} from '@/test/fixtures/public';
import { server } from '@/test/msw';
import { resetCacheCalls } from '@/test/next-cache';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

vi.mock('next/cache', async () => (await import('@/test/next-cache')).nextCacheMock);
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/server', () => ({ connection: async () => undefined }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  permanentRedirect: () => {
    throw new Error('NEXT_REDIRECT');
  },
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string | { pathname: string; query?: Record<string, string> };
    children: ReactNode;
  }) => (
    <a
      {...rest}
      href={
        typeof href === 'string'
          ? href
          : `${href.pathname}${href.query ? `?${new URLSearchParams(href.query)}` : ''}`
      }
    >
      {children}
    </a>
  ),
}));
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { default: ClubPage } = await import('@/app/[locale]/(public)/kulupler/[slug]/page');
const { default: ClubPostsPage } =
  await import('@/app/[locale]/(public)/kulupler/[slug]/duyurular/page');
const { readClubTab, clubSocialLinks, toClubView } = await import('./view');

const C = tr.clubs;
const SLUG = 'odtu-robotik';
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const params = Promise.resolve({ locale: 'tr', slug: SLUG });
const search = (values: Record<string, string> = {}) => Promise.resolve(values);

function stub({
  claim = 'claimed' as 'claimed' | 'unclaimed',
  upcoming = [publicEvent({ title: 'Go atölyesi', starts_at: day(3), ends_at: day(3) })],
  past = [
    publicEvent({
      event_id: '0192f0a4-7b1c-7d2e-8f3a-000000000001',
      slug: 'eski',
      title: 'Geçen ayın söyleşisi',
      starts_at: day(-30),
      ends_at: day(-30),
      status: 'completed',
    }),
  ],
  posts = [publicPost()],
} = {}) {
  const pastQueries: URLSearchParams[] = [];
  server.use(
    getGetOrgBySlugMockHandler(publicOrg({ logo_url: undefined, logo_public_url: undefined })),
    getGetClubMockHandler(
      publicClub({ claim_status: claim, org: publicOrg({ follower_count: 1240 }) }),
    ),
    getListEventsMockHandler(({ request }) => {
      const query = new URL(request.url).searchParams;
      if (query.get('starts_to')) {
        pastQueries.push(query);
        return { items: past } as never;
      }
      return { items: upcoming } as never;
    }),
    getListPostsMockHandler({ items: posts } as never),
  );
  return pastQueries;
}

async function render(element: ReactElement) {
  return renderWithProviders((await resolveServerTree(element)) as ReactElement);
}

beforeEach(resetCacheCalls);

describe('/kulupler/[slug] (WEB-100)', () => {
  it('başlık: tek h1, doğrulama tiki, tek satır bilgi, Takip et birincil, Instagram glifi + "Instagram’da takip et"', async () => {
    stub();
    const { container } = await render(await ClubPage({ params, searchParams: search() }));
    const h1 = screen.getAllByRole('heading', { level: 1 });
    expect(h1.map((h) => h.textContent)).toEqual(['ODTÜ Robotik']);
    expect(screen.getByRole('img', { name: tr.koro.club.verified })).toBeTruthy();
    expect(screen.getByText('ODTÜ · Teknoloji · 1.240 takipçi')).toBeTruthy();

    // Oturumsuz: "Takip et" birincil (dolgu) giriş bağlantısı, "Kulübe katıl" ikincil.
    const follow = screen.getByRole('link', { name: tr.follows.actions.follow });
    expect(follow.getAttribute('href')).toContain('/giris');
    expect(follow.className).toContain('bg-primary');
    expect(screen.getByRole('link', { name: tr.follows.actions.join }).className).not.toContain(
      'bg-primary',
    );

    const social = screen.getByRole('list', { name: C.social });
    const instagram = within(social).getByRole('link', {
      name: new RegExp(tr.koro.source.followOnInstagram),
    });
    expect(instagram.getAttribute('href')).toBe('https://instagram.com/robotik');
    const glyph = instagram.querySelector('[data-slot="instagram-glifi"] svg');
    expect(glyph?.getAttribute('class')).toContain('size-[29px]');
    expect(glyph?.getAttribute('class')).toContain('fill-current');
    // javascript: adresi bağlantı olmaz; web sitesi genel simgeyle.
    expect(within(social).getByRole('link', { name: tr.koro.social.website })).toBeTruthy();
    expect(container.innerHTML).not.toContain('javascript:');

    // Sekmeler: Etkinlikler seçili, Hakkında, Duyurular (duyuru var).
    const tabs = screen.getByRole('navigation', { name: C.tabs.label });
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')]),
    ).toEqual([
      [C.tabs.events, `/kulupler/${SLUG}`, 'page'],
      [C.tabs.about, `/kulupler/${SLUG}?sekme=hakkinda`, null],
      [C.tabs.posts, `/kulupler/${SLUG}/duyurular`, null],
    ]);
    // İlk ekranda açıklama paragrafı yok (Hakkında sekmesinde).
    expect(screen.queryByText('Robot yapan öğrenciler.')).toBeNull();
  });

  it('etkinlikler: yaklaşanlar kart, geçmiş daraltılmış (dünün sonuna kadar, en yeni yayın önce)', async () => {
    const pastQueries = stub();
    const { container } = await render(await ClubPage({ params, searchParams: search() }));
    expect(screen.getByRole('link', { name: 'Go atölyesi' })).toBeTruthy();
    const details = container.querySelector('details');
    expect(details?.hasAttribute('open')).toBe(false);
    expect(within(details as HTMLElement).getByText(C.pastEvents)).toBeTruthy();
    expect(
      within(details as HTMLElement).getByRole('link', { name: 'Geçen ayın söyleşisi' }),
    ).toBeTruthy();
    expect(pastQueries[0]?.get('org_id')).toBe(CLUB_ORG_ID);
    expect(pastQueries[0]?.get('sort')).toBe('-published_at');
    expect(pastQueries[0]?.get('starts_to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('sahiplenilmemiş kulüp: üst bant ve tik yok, en altta "Bu kulübü yönetiyor musun? Sahiplen"', async () => {
    stub({ claim: 'unclaimed', upcoming: [], past: [], posts: [] });
    const { container } = await render(await ClubPage({ params, searchParams: search() }));
    expect(screen.queryByRole('img', { name: tr.koro.club.verified })).toBeNull();
    expect(container.textContent).not.toContain('sahiplenilmedi');
    const claim = screen.getByRole('link', { name: C.claim });
    expect(claim.getAttribute('href')).toContain(CLUB_ORG_ID);
    expect(claim.closest('p')?.textContent).toBe(`${C.claimPrompt} ${C.claim}`);
    // Boş durum tek cümle; geçmiş ve duyuru yoksa bölüm/sekme yok.
    expect(screen.getByText(C.noEvents)).toBeTruthy();
    expect(container.querySelector('details')).toBeNull();
    const tabs = screen.getByRole('navigation', { name: C.tabs.label });
    expect(within(tabs).queryByRole('link', { name: C.tabs.posts })).toBeNull();
  });

  it('Hakkında sekmesi: açıklama ve bilgiler, üniversite sayfasına bağlantı', async () => {
    stub();
    await render(await ClubPage({ params, searchParams: search({ sekme: 'hakkinda' }) }));
    const tabs = screen.getByRole('navigation', { name: C.tabs.label });
    expect(
      within(tabs).getByRole('link', { name: C.tabs.about }).getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getByText('Robot yapan öğrenciler.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Orta Doğu Teknik Üniversitesi' }).getAttribute('href'),
    ).toBe('/universiteler/u1');
    expect(screen.queryByRole('link', { name: 'Go atölyesi' })).toBeNull();
  });

  it('Duyurular sekmesi: kulübün başlığı ve sekmeleri, tek h1', async () => {
    stub();
    await render(
      (await ClubPostsPage({ params, searchParams: search() })) as unknown as ReactElement,
    );
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
      'ODTÜ Robotik',
    ]);
    const tabs = screen.getByRole('navigation', { name: C.tabs.label });
    expect(
      within(tabs).getByRole('link', { name: C.tabs.posts }).getAttribute('aria-current'),
    ).toBe('page');
  });
});

describe('kulüp görünüm yardımcıları', () => {
  it('sekme: yalnız "hakkinda" tanınır', () => {
    expect(readClubTab('hakkinda')).toBe('about');
    expect(readClubTab(['hakkinda', 'x'])).toBe('about');
    expect(readClubTab('duyurular')).toBe('events');
    expect(readClubTab(undefined)).toBe('events');
  });

  it('sosyal bağlantılar: org web sitesi ayrı ağ olarak yoksa eklenir', () => {
    const view = toClubView(publicClub());
    expect(clubSocialLinks(view).map((l) => l.network)).toEqual(['instagram', 'website']);
    const withSite = toClubView(
      publicClub({ social_links: { website: 'https://robotik.example/' } }),
    );
    expect(clubSocialLinks(withSite)).toHaveLength(1);
  });
});
