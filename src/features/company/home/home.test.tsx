// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetCompanyStatsUrl,
  getGetOrgHomeSummaryUrl,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { CompanyStats, HomeSummary, SponsoredEventDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { orgPanelPaths, SECURITY_PATH } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import type { CompanyMetricKey } from '../insights/model';
import { entryChart, entryRate, metricContext, nextSponsoredEvent } from './home-model';

const { read, context } = vi.hoisted(() => ({ read: vi.fn(), context: vi.fn() }));
vi.mock('@/features/org/server/context', () => ({ openOrgPage: context }));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/features/auth/server/current-user', () => ({
  getCurrentUser: async () => ({ mfa_enabled: false }),
}));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { default: Home } = await import('@/app/[locale]/(org)/sirket/[org]/page');

const ORG = '0192f0a4-1111-7000-8000-000000000001';
const paths = orgPanelPaths('company', ORG);
const params = Promise.resolve({ locale: 'tr', org: ORG });
const RANGE = { from: '2026-11-21', to: '2026-12-20' };
const H = tr.company.home;
const owner = {
  orgId: ORG,
  paths,
  org: { status: 'active' },
  management: true,
  role: 'company_owner',
};

const est = (count: number | null) => ({ count, below_threshold: count === null });

function event(over: Partial<SponsoredEventDTO>): SponsoredEventDTO {
  return {
    event_id: 'e0',
    title: 'Etkinlik',
    held: true,
    status: 'completed',
    starts_at: '2026-11-27T09:00:00Z',
    organizer_org_id: ORG,
    organizer_name: 'Kulüp',
    organizer_kind: 'club',
    orders: 1,
    order_statuses: [],
    lines: 1,
    by_fulfillment: [],
    delivered: 0,
    has_evidence: false,
    evidence_attached: 0,
    evidence_rejected: 0,
    last_ordered_at: '2026-12-01T09:00:00Z',
    participation: null,
    ...over,
  };
}

const EVENTS: SponsoredEventDTO[] = [
  event({
    event_id: 'e1',
    title: 'ARTLAB 2026',
    participation: { registered: est(600), checked_in: est(350) },
  }),
  event({
    event_id: 'e2',
    title: 'Kariyer Günü',
    participation: { registered: est(40), checked_in: est(null) },
  }),
  event({ event_id: 'e3', title: 'Gizli kategori', participation: null }),
  event({
    event_id: 'e4',
    title: 'Yapay Zekâ Zirvesi',
    held: false,
    status: 'published',
    starts_at: '2027-01-12T09:00:00Z',
  }),
  event({
    event_id: 'e5',
    title: 'İptal',
    held: false,
    status: 'cancelled',
    starts_at: '2026-12-25T09:00:00Z',
  }),
  event({
    event_id: 'e6',
    title: 'Hackathon',
    held: false,
    status: 'published',
    starts_at: '2027-02-01T09:00:00Z',
  }),
];

const STATS: CompanyStats = {
  range: RANGE,
  audience: { active_segments: 1, segments: [] },
  posts: { published: 6, targeted: 3, likes: 184, saves: 41 },
  dispatches: { count: 0, by_status: [], eligible: est(null), sent: est(null) },
  contact_requests: {
    sent: 14,
    by_status: [
      { key: 'accepted', count: 5 },
      { key: 'pending', count: 3 },
      { key: 'declined', count: 4 },
      { key: 'expired', count: 1 },
      { key: 'withdrawn', count: 1 },
    ],
    acceptance_rate: 0.5,
  },
  package: [{ feature: 'contact_request', total: 30, used: 14, remaining: 16 }],
  sponsorship: {
    orders: 2,
    by_status: [
      { key: 'awaiting_payment', count: 1 },
      { key: 'paid', count: 1 },
    ],
    lines: 3,
    by_fulfillment: [],
    delivered: 0,
    awaiting_delivery: 0,
    awaiting_confirmation: 0,
    event_count: EVENTS.length,
    events: EVENTS,
  },
};

const SUMMARY: HomeSummary = {
  org_kind: 'company',
  range: RANGE,
  todos: [],
  metrics: [
    { key: 'posts_published', format: 'count', value: 6 },
    { key: 'contact_requests_sent', format: 'count', value: 14 },
    { key: 'contact_acceptance_rate', format: 'rate', value: 0.5 },
    { key: 'orders_placed', format: 'count', value: 2 },
  ],
};

const EMPTY_STATS: CompanyStats = {
  ...STATS,
  audience: { active_segments: 0, segments: [] },
  posts: { published: 0, targeted: 0, likes: 0, saves: 0 },
  contact_requests: { sent: 0, by_status: [], acceptance_rate: null },
  package: [],
  sponsorship: { ...STATS.sponsorship, orders: 0, lines: 0, by_status: [], events: [] },
};

type Answer = HomeSummary | null | 'hata' | 'mfa';
function answer(summary: Answer, stats: CompanyStats | null | 'hata' = STATS) {
  read.mockImplementation(async (path: string) => {
    if (path === getGetOrgHomeSummaryUrl(ORG)) {
      if (summary === 'hata') throw new ApiError(503, { code: 'unavailable' });
      if (summary === 'mfa') throw new ApiError(403, { code: 'authz.mfa_required' });
      if (summary === null) throw new ApiError(403, { code: 'forbidden' });
      return { status: 200, data: summary };
    }
    if (path === getGetCompanyStatsUrl(ORG, RANGE)) {
      if (stats === 'hata') throw new ApiError(502, { code: 'bad_gateway' });
      if (stats === null) throw new ApiError(403, { code: 'forbidden' });
      return { status: 200, data: stats };
    }
    throw new Error(path);
  });
}

async function draw() {
  return renderWithProviders((await resolveServerTree(<Home params={params} />)) as ReactElement);
}

const region = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  context.mockResolvedValue(owner);
  read.mockReset();
});

describe('ana sayfa modeli (saf)', () => {
  const m = (key: CompanyMetricKey, value: number | null) =>
    ({ key, value, format: key === 'contact_acceptance_rate' ? 'rate' : 'count' }) as never;

  it('bağlam cümleleri yalnız sözleşmedeki alanlardan', () => {
    expect(metricContext(m('posts_published', 6), STATS)).toEqual({
      id: 'posts',
      values: { count: 3 },
    });
    expect(
      metricContext(m('posts_published', 6), { ...STATS, posts: { ...STATS.posts, targeted: 0 } }),
    ).toEqual({ id: 'postsNone' });
    expect(metricContext(m('posts_published', 0), STATS)).toBeNull();
    expect(metricContext(m('contact_requests_sent', 14), STATS)).toEqual({
      id: 'rights',
      values: { total: 30, remaining: 16 },
    });
    expect(metricContext(m('contact_requests_sent', 14), { ...STATS, package: [] })).toBeNull();
    expect(metricContext(m('contact_acceptance_rate', 0.5), STATS)).toEqual({
      id: 'rate',
      values: { answered: 10, accepted: 5 },
    });
    expect(metricContext(m('contact_acceptance_rate', null), null)).toEqual({ id: 'rateNone' });
    expect(metricContext(m('orders_placed', 2), STATS)).toEqual({
      id: 'ordersAwaiting',
      values: { count: 1 },
    });
    expect(
      metricContext(m('orders_placed', 2), {
        ...STATS,
        sponsorship: { ...STATS.sponsorship, by_status: [{ key: 'paid', count: 2 }] },
      }),
    ).toEqual({ id: 'ordersNoneAwaiting' });
    expect(metricContext(m('orders_placed', 2), null)).toBeNull();
  });

  it('giriş grafiği: eşik altı giriş yüzdesiz ve toplamsız; katılımsız yapılmış etkinlik sayılır', () => {
    const chart = entryChart(EVENTS);
    expect(chart.rows.map((r) => [r.title, r.registered, r.checkedIn])).toEqual([
      ['ARTLAB 2026', 600, 350],
      ['Kariyer Günü', 40, null],
    ]);
    expect(chart.total).toBeNull();
    expect(chart.hidden).toBe(1);
    expect(entryRate(chart.rows[0]!)).toBeCloseTo(350 / 600);
    expect(entryRate(chart.rows[1]!)).toBeNull();
    expect(entryChart(EVENTS.slice(0, 1)).total).toBe(350);
  });

  it('sıradaki: yayımda, yapılmamış, en erken; iptal ve tarihsiz değil', () => {
    expect(nextSponsoredEvent(EVENTS)?.title).toBe('Yapay Zekâ Zirvesi');
    expect(nextSponsoredEvent(EVENTS.slice(0, 3))).toBeUndefined();
  });
});

describe('şirket ana sayfası (v1.2)', () => {
  it('istatistiği özetin dönemiyle okur; dört sayı + bağlam, iki grafik; eski kartlar yok', async () => {
    answer(SUMMARY);
    await draw();
    expect(read.mock.calls.map(([path]) => path)).toEqual([
      getGetOrgHomeSummaryUrl(ORG),
      getGetCompanyStatsUrl(ORG, RANGE),
    ]);
    const sayilar = within(region(H.sayilar.baslik));
    for (const text of [
      '3 tanesi hedefli kitleye',
      '30 haktan 16 tanesi kaldı',
      '10 yanıtın 5 tanesi kabul',
      '1 tanesi ödeme bekliyor',
    ]) {
      expect(sayilar.getByText(text)).toBeTruthy();
    }
    expect(sayilar.getByRole('link', { name: H.sayilar.tumu }).getAttribute('href')).toBe(
      paths.results,
    );
    const giris = within(region(H.giris.baslik));
    expect(giris.getByText(/kayıt ve giriş tahmini/)).toBeTruthy();
    expect(
      giris.getByRole('img', {
        name: 'ARTLAB 2026: kayıt yaklaşık 600, giriş yaklaşık 350, giriş oranı %58',
      }),
    ).toBeTruthy();
    expect(
      giris.getByRole('img', { name: 'Kariyer Günü: kayıt yaklaşık 40, giriş 10’dan az' }),
    ).toBeTruthy();
    expect(
      giris.getByText('1 etkinliğin katılım sayısı gösterilemediği için grafikte yok.'),
    ).toBeTruthy();
    expect(giris.getByText(/^Sıradaki: Yapay Zekâ Zirvesi · 12 Oca/)).toBeTruthy();
    expect(giris.getByText(H.giris.kapsam)).toBeTruthy();
    const talep = within(region(H.talep.baslik));
    expect(
      talep.getByText(
        (_, el) =>
          el?.tagName === 'P' &&
          el.textContent === '14 talebin 5 tanesi kabul edildi, 3 tanesi yanıt bekliyor.',
      ),
    ).toBeTruthy();
    expect(
      talep.getByRole('img', {
        name: 'İletişim talepleri: Kabul edildi 5, Yanıt bekliyor 3, Reddedildi 4, Süresi doldu 1, Geri çekildi 1',
      }),
    ).toBeTruthy();
    expect(talep.getByRole('link', { name: H.talep.git }).getAttribute('href')).toBe(
      paths.company.contactRequests,
    );
    expect(screen.getByText(H.gizlilik)).toBeTruthy();
    for (const gone of [
      'Yapılacaklar',
      'Sponsorluk teslimleri',
      'Bildirim gönderimleri',
      'Kitleler',
    ]) {
      expect(screen.queryByText(new RegExp(gone))).toBeNull();
    }
  });

  it('girişlerin hepsi eşik üstündeyse toplam cümlesi', async () => {
    answer(SUMMARY, {
      ...STATS,
      sponsorship: { ...STATS.sponsorship, events: EVENTS.slice(0, 1) },
    });
    await draw();
    expect(
      within(region(H.giris.baslik)).getByText(
        (_, el) =>
          el?.tagName === 'P' &&
          el.textContent === 'Sponsor olduğun 1 etkinliğe yaklaşık 350 öğrenci girdi.',
      ),
    ).toBeTruthy();
  });

  it('oran yok: "veri yok" + "Henüz yanıtlanan talep yok"', async () => {
    answer(
      {
        ...SUMMARY,
        metrics: SUMMARY.metrics!.map((x) =>
          x.key === 'contact_acceptance_rate' ? { ...x, value: null } : x,
        ),
      },
      {
        ...STATS,
        contact_requests: {
          sent: 2,
          by_status: [{ key: 'pending', count: 2 }],
          acceptance_rate: null,
        },
      },
    );
    await draw();
    const sayilar = within(region(H.sayilar.baslik));
    expect(sayilar.getByText('veri yok')).toBeTruthy();
    expect(sayilar.getByText(H.baglam.rateNone)).toBeTruthy();
  });

  it('boş dönem: bağlamsız sayılar + boş durum, grafik yok', async () => {
    answer(
      {
        ...SUMMARY,
        metrics: SUMMARY.metrics!.map((x) => ({ ...x, value: x.format === 'rate' ? null : 0 })),
      },
      EMPTY_STATS,
    );
    await draw();
    expect(screen.getByText(H.bos.baslik)).toBeTruthy();
    expect(screen.getByRole('link', { name: H.bos.eylem }).getAttribute('href')).toBe(
      paths.newPost,
    );
    expect(screen.queryByText(H.baglam.rateNone)).toBeNull();
    expect(screen.queryByRole('region', { name: H.giris.baslik })).toBeNull();
  });

  it('incelemedeki şirket: sayı yok, kapalı "Duyuru yaz" + neden; istatistik okunmaz', async () => {
    context.mockResolvedValue({ ...owner, org: { status: 'pending_review' } });
    answer(SUMMARY);
    await draw();
    expect(screen.queryByRole('region', { name: H.sayilar.baslik })).toBeNull();
    const yaz = screen.getByRole('button', { name: H.bos.eylem });
    expect(yaz.hasAttribute('disabled')).toBe(true);
    expect(document.getElementById(yaz.getAttribute('aria-describedby')!)?.textContent).toBe(
      tr.company.insights.onay.neden,
    );
    expect(read).toHaveBeenCalledOnce();
  });

  it('istatistik okunamazsa sayılar bağlamsız, grafiklerin yerinde "Yüklenemedi."', async () => {
    answer(SUMMARY, 'hata');
    await draw();
    expect(region(H.sayilar.baslik)).toBeTruthy();
    expect(screen.queryByText('30 haktan 16 tanesi kaldı')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain(tr.company.insights.hata.baslik);
    expect(screen.queryByRole('region', { name: H.giris.baslik })).toBeNull();
  });

  it('özet okunamazsa sayfa yerinde "Yüklenemedi."; istatistik okunmaz', async () => {
    answer('hata');
    await draw();
    expect(screen.getByRole('alert').textContent).toContain(tr.company.insights.hata.baslik);
    expect(read).toHaveBeenCalledOnce();
  });

  it('MFA eksikse boş sayfa değil doğrulama uyarısı; istatistik okunmaz (WEB-207)', async () => {
    const F = tr.org.forbidden;
    answer('mfa');
    await draw();
    expect(screen.getByRole('heading', { name: F.mfaTitle })).toBeTruthy();
    expect(screen.getByRole('link', { name: F.mfaSetup }).getAttribute('href')).toBe(SECURITY_PATH);
    expect(read).toHaveBeenCalledOnce();
  });

  it('incelemedeki şirkette MFA eksikliği inceleme ekranını örtmez', async () => {
    context.mockResolvedValue({ ...owner, org: { status: 'pending_review' } });
    answer('mfa');
    await draw();
    expect(screen.getByRole('button', { name: H.bos.eylem }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText(tr.org.forbidden.mfaTitle)).toBeNull();
  });

  it('işe alım rolü: sayılar var, istatistik ve grafik yok', async () => {
    context.mockResolvedValue({ ...owner, role: 'recruiter', management: false });
    answer(SUMMARY);
    await draw();
    expect(region(H.sayilar.baslik)).toBeTruthy();
    expect(read).toHaveBeenCalledOnce();
    expect(screen.queryByRole('region', { name: H.talep.baslik })).toBeNull();
  });

  it('talep yoksa tek cümle; Go 403 özetinde sayı yok', async () => {
    answer(SUMMARY, {
      ...STATS,
      contact_requests: { sent: 0, by_status: [], acceptance_rate: null },
    });
    const view = await draw();
    expect(within(region(H.talep.baslik)).getByText(H.talep.bos)).toBeTruthy();
    view.unmount();
    answer(null);
    await draw();
    expect(screen.queryByRole('region', { name: H.sayilar.baslik })).toBeNull();
    expect(screen.queryByText(tr.org.forbidden.mfaTitle)).toBeNull();
  });
});
