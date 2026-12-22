// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAdminGetIngestSummaryUrl } from '@/lib/api/generated/endpoints/ingest/ingest';
import { getAdminGetProductMetricsUrl } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import {
  getGetAdminQueuesUrl,
  getGetAdminStatsUrl,
} from '@/lib/api/generated/endpoints/stats/stats';
import type {
  MetricDTO,
  PlatformStats,
  ProductMetricsDTO,
  QueueStats,
  WeeklyCountDTO,
} from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { ADMIN_PATHS, SECURITY_PATH } from '@/lib/routes';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import type { PlatformRole } from '../roles';
import { studentChart, weeklyChart, weekSegments } from './charts';
import {
  activePreset,
  homeAlerts,
  homeKpis,
  isDefaultPeriod,
  pendingBoxes,
  presetHref,
  requestIdOf,
  waitingDays,
} from './home';

const { read, context, me } = vi.hoisted(() => ({
  read: vi.fn(),
  context: vi.fn(),
  me: { mfa_enabled: true },
}));
vi.mock('@/features/auth/server/current-user', () => ({ getCurrentUser: async () => me }));
let locale: 'tr' | 'en' = 'tr';
afterEach(() => {
  locale = 'tr';
});
vi.mock('@/features/admin/server/context', () => ({ openAdminPage: context }));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getFormatter: async () =>
    createFormatter({
      locale,
      timeZone: 'Europe/Istanbul',
      now: new Date('2026-12-02T09:00:00Z'),
    }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale,
      messages: locale === 'en' ? en : tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { HomeAlerts, HomeKpis, RangeMenu, HomeSectionError } =
  await import('./components/home-sections');
const { HomeCharts } = await import('./components/home-charts');
const { PendingWork } = await import('./components/pending-work');
const { default: Page } = await import('@/app/[locale]/(admin)/admin/page');

const H = tr.admin.home;
const TODAY = '2026-12-02';

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement, { locale });
}

const NONE: QueueStats = {
  org_reviews: null,
  tax_id_reviews: null,
  club_claims: null,
  content_reports: null,
  kvkk_requests: null,
  student_documents: null,
  oldest_waiting_at: {
    org_reviews: null,
    tax_id_reviews: null,
    club_claims: null,
    content_reports: null,
    kvkk_requests: null,
    student_documents: null,
  },
};

const metric = (over: Partial<MetricDTO>): MetricDTO => ({
  metric: 'x',
  unit: 'count',
  numerator: 1,
  denominator: null,
  value: 1,
  suppressed: false,
  ...over,
});

const students = (over: Partial<MetricDTO> = {}) =>
  metric({
    metric: 'verified_active_students',
    numerator: 1120,
    denominator: 2140,
    value: 1120,
    ...over,
  });
const clubs = (over: Partial<MetricDTO> = {}) =>
  metric({ metric: 'verified_clubs', numerator: 41, denominator: 273, value: 41, ...over });
const engaged = (count: number | null) =>
  metric({
    metric: 'engaged_verified_students',
    numerator: count,
    value: count,
    suppressed: count === null,
  });
const platform = (accounts: number, upcoming = 22, held?: number) =>
  ({
    ...(held === undefined ? {} : { clubs: { active_in_range: held } }),
    users: { by_persona: accounts ? [{ key: 'student', count: accounts }] : [] },
    events: { upcoming },
  }) as unknown as PlatformStats;

describe('yönetim açılışı', () => {
  async function open(
    roles: PlatformRole[],
    queues: QueueStats | ApiError,
    ingest?: number | ApiError,
    {
      metrics = () => new ApiError(403, null),
      stats = new ApiError(403, null),
      search = {},
    }: {
      metrics?: (from: string | null) => ProductMetricsDTO | ApiError;
      stats?: PlatformStats | ApiError;
      search?: Record<string, string>;
    } = {},
  ) {
    context.mockResolvedValue({ roles });
    read.mockReset().mockImplementation(async (url: string) => {
      if (url === getGetAdminQueuesUrl()) {
        if (queues instanceof ApiError) throw queues;
        return { status: 200, data: queues };
      }
      if (url.startsWith(getAdminGetProductMetricsUrl())) {
        const answer = metrics(new URL(url, 'http://go').searchParams.get('from'));
        if (answer instanceof ApiError) throw answer;
        return { status: 200, data: answer };
      }
      if (url === getGetAdminStatsUrl()) {
        if (stats instanceof ApiError) throw stats;
        return { status: 200, data: stats };
      }
      if (url === getAdminGetIngestSummaryUrl() && ingest !== undefined) {
        if (ingest instanceof ApiError) throw ingest;
        return {
          status: 200,
          data: { pending_review: ingest, sources: { failing: 0, silent: 0 } },
        };
      }
      throw new Error(url);
    });
    return draw(
      <Page params={Promise.resolve({ locale })} searchParams={Promise.resolve(search)} />,
    );
  }

  it('finans rolünde sayaç yokken üç iş listesi var, sayı ve boşluk iddiası yok', async () => {
    await open(['finance_admin'], NONE);
    const section = screen.getByRole('region', { name: H.finance.title });
    expect(
      within(section)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      `${ADMIN_PATHS.finance.transfers}?durum=unmatched`,
      `${ADMIN_PATHS.finance.refunds}?durum=requested`,
      ADMIN_PATHS.finance.payables,
    ]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(H.title);
    expect(section.textContent).not.toMatch(/\d/);
    expect(screen.queryByText(H.pending.none)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('finans bağlantıları kuyruk okuma hatasında da çalışır, hata boş liste değildir', async () => {
    await open(['finance_admin'], new ApiError(503, null));
    expect(screen.getByText(H.error.message)).toBeTruthy();
    expect(screen.getByRole('link', { name: H.finance.transfers })).toBeTruthy();
    expect(screen.queryByText(H.pending.none)).toBeNull();
  });

  it('toplama okunamazsa diğer sayaçların sıfır olması bekleyen iş yok anlamına gelmez', async () => {
    await open(['platform_admin'], { ...NONE, org_reviews: 0 }, new ApiError(503, null));
    expect(screen.getByText(H.error.message)).toBeTruthy();
    expect(screen.queryByText(H.pending.none)).toBeNull();
    expect(screen.queryByRole('region', { name: H.finance.title })).toBeNull();
  });

  it('genel sayaçlar gelmese de başka uçtan gelen etkinlik onaylarını korur', async () => {
    await open(['platform_admin'], new ApiError(503, null), 3);
    expect(screen.getByText(H.error.message)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /3 etkinlik onay bekliyor/ }).getAttribute('href'),
    ).toBe(ADMIN_PATHS.importedEvents);
    expect(screen.queryByText(H.pending.none)).toBeNull();
  });

  it('yetki dışı okumada toplama sıfırıyla genel boşluk veya hata göstermez', async () => {
    await open(['platform_admin'], new ApiError(403, null), 0);
    expect(screen.queryByText(H.error.message)).toBeNull();
    expect(screen.queryByText(tr.org.forbidden.mfaTitle)).toBeNull();
    expect(screen.queryByText(H.pending.none)).toBeNull();
    expect(screen.queryByRole('region', { name: H.pending.title })).toBeNull();
  });

  it('oturumda ikinci adım eksikse sayıların yerinde tek uyarı; bağlantılar kalır (WEB-209)', async () => {
    const F = tr.org.forbidden;
    const mfa = () => new ApiError(403, { code: 'authz.mfa_required' });
    const all = { metrics: mfa, stats: mfa() };
    const view = await open(['platform_admin', 'finance_admin'], mfa(), mfa(), all);
    expect(screen.getAllByRole('heading', { level: 2, name: F.mfaTitle })).toHaveLength(1);
    expect(screen.getByText(F.mfaVerifyBody)).toBeTruthy();
    // Kod düğmesi kabuğun sağlayıcısını ister; `e2e/panel-layout.spec.ts`'te sınanır.
    expect(screen.queryByRole('link', { name: F.mfaSetup })).toBeNull();
    expect(screen.queryByText(H.error.message)).toBeNull();
    expect(screen.queryByText(H.pending.none)).toBeNull();
    expect(screen.getByRole('link', { name: H.finance.transfers })).toBeTruthy();
    view.unmount();
    me.mfa_enabled = false;
    try {
      await open(['moderator'], mfa());
      expect(screen.getByRole('link', { name: F.mfaSetup }).getAttribute('href')).toBe(
        SECURITY_PATH,
      );
    } finally {
      me.mfa_enabled = true;
    }
  });

  const report = (from: string | null): ProductMetricsDTO => ({
    from: from ?? '2026-11-03',
    to: TODAY,
    as_of: '2026-12-02T08:00:00Z',
    period: [engaged(from ? 96 : 318)],
    current: [students(), clubs()],
    active_students_weekly: [],
  });

  it('son işlemler yok, denetim kaydı okunmaz; grafikler dönem seçiminden etkilenmez', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-02T09:00:00Z'), toFake: ['Date'] });
    try {
      await open(['platform_admin'], NONE, 0, {
        metrics: report,
        stats: platform(3120),
        search: { baslangic: '2026-11-26' },
      });
    } finally {
      vi.useRealTimers();
    }
    expect(read.mock.calls.map(([url]) => url).filter((url) => url.includes('audit'))).toEqual([]);
    const kpis = screen.getByRole('region', { name: H.kpis.title });
    expect(within(kpis).getByText('96')).toBeTruthy();
    expect(screen.getByText(H.charts.period)).toBeTruthy();
    const chart = screen.getByRole('region', { name: H.charts.students.title });
    expect(within(chart).getAllByText('318').length).toBeGreaterThan(0);
    expect(within(chart).queryByText('96')).toBeNull();
    // Menüde zaten var; platform yöneticisinin sayfasında ayrıca bağlantı yok.
    expect(screen.queryByRole('link', { name: tr.admin.audit.title })).toBeNull();
  });

  it('dönem son 30 günse ölçümler bir kez okunur', async () => {
    await open(['platform_admin'], NONE, 0, { metrics: report, stats: platform(3120) });
    const urls = read.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.startsWith(getAdminGetProductMetricsUrl()))).toHaveLength(1);
  });

  it('öğrenci sayıları okunamazsa yalnız o kart hata verir, dört sayı ve kulüpler kalır', async () => {
    await open(['platform_admin'], NONE, 0, {
      metrics: report,
      stats: new ApiError(503, null),
    });
    const chart = screen.getByRole('region', { name: H.charts.students.title });
    expect(within(chart).getByText(H.error.message)).toBeTruthy();
    expect(within(chart).queryByRole('listitem')).toBeNull();
    expect(screen.getAllByText(H.error.message)).toHaveLength(1);
    const clubCard = screen.getByRole('region', { name: H.charts.clubs.title });
    expect(within(clubCard).getAllByText('273').length).toBeGreaterThan(0);
    expect(clubCard.textContent).not.toContain('yaklaşan');
  });

  it('ölçümler okunamazsa tek hata var, grafik yok', async () => {
    await open(['platform_admin'], NONE, 0, {
      metrics: () => new ApiError(503, null),
      stats: platform(3120),
    });
    expect(screen.getAllByText(H.error.message)).toHaveLength(1);
    expect(screen.queryByRole('region', { name: H.charts.students.title })).toBeNull();
    expect(screen.queryByText(H.charts.period)).toBeNull();
  });

  it.each([
    ['support', { student_documents: 2 }, ADMIN_PATHS.eduVerifications],
    ['moderator', { content_reports: 3 }, ADMIN_PATHS.reports],
    ['dpo', { kvkk_requests: 1 }, ADMIN_PATHS.dataRequests],
  ] as const)('%s yalnız kendi kuyruğunu görür', async (role, counts, href) => {
    await open([role], { ...NONE, ...counts });
    expect(screen.queryByRole('region', { name: H.finance.title })).toBeNull();
    const pending = screen.getByRole('region', { name: H.pending.title });
    expect(within(pending).getByRole('link').getAttribute('href')).toBe(href);
    expect(screen.queryByText(H.kpis.title)).toBeNull();
    if (role === 'dpo') {
      expect(screen.getByText('1 KVKK talebi işlem bekliyor')).toBeTruthy();
      expect(screen.getByRole('link', { name: tr.admin.audit.title }).getAttribute('href')).toBe(
        ADMIN_PATHS.audit,
      );
    } else {
      expect(screen.queryByRole('link', { name: tr.admin.audit.title })).toBeNull();
    }
    expect(screen.queryByText(H.charts.period)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('genel bakış kararları (WEB-102)', () => {
  it('bekleyen işler: sayılmamış kuyruk yok, sıfır kutu gizli, hiç sayılmamışsa bölüm yok', () => {
    expect(pendingBoxes(NONE, false)).toBeNull();
    expect(pendingBoxes({ ...NONE, org_reviews: 0, club_claims: 0 }, false)).toEqual([]);
    const boxes = pendingBoxes({ ...NONE, org_reviews: 2, club_claims: 0, kvkk_requests: 1 }, true);
    expect(boxes?.map((b) => b.key)).toEqual(['orgReviews', 'kvkkRequestsSecondApproval']);
  });

  it('bekleyen işler: toplamanın onay kuyruğu (BE-231 özeti) sonda; sıfırsa gizli, kuyruk sayılmasa da bölüm var', () => {
    const boxes = pendingBoxes({ ...NONE, org_reviews: 1 }, false, 9);
    expect(boxes?.map((b) => [b.key, b.value, b.href])).toEqual([
      ['orgReviews', 1, { pathname: ADMIN_PATHS.orgs, query: { durum: 'pending_review' } }],
      ['ingestQueue', 9, ADMIN_PATHS.importedEvents],
    ]);
    expect(pendingBoxes(NONE, false, 0)).toEqual([]);
    expect(pendingBoxes(NONE, false, null)).toBeNull();
  });

  it('uyarılar (BE-231 özeti): hatalı ve sessiz kaynak sayısı; sıfırsa uyarı yok, harcama uyarısı yok', () => {
    const summary = (sources: { failing: number; silent: number }) => ({
      pending_review: 0,
      sources: { healthy: 4, paused: 1, total: 5 + sources.failing + sources.silent, ...sources },
      month: {
        start: '2026-12-01T00:00:00+03:00',
        spend_usd_micros: 49_000_000,
        cap_usd_micros: 50_000_000,
        calls: 12,
      },
    });
    expect(homeAlerts(summary({ failing: 0, silent: 0 }))).toEqual([]);
    expect(homeAlerts(summary({ failing: 2, silent: 1 }))).toEqual([
      { kind: 'failingSources', count: 2, href: ADMIN_PATHS.ingestSources },
      { kind: 'silentSources', count: 1, href: ADMIN_PATHS.ingestSources },
    ]);
  });

  it('dört ölçüm: kuzey yıldızı başta, dönem ve anlıktan, eksik olan atlanır', () => {
    const metrics: ProductMetricsDTO = {
      from: '2026-11-03',
      to: TODAY,
      as_of: '2026-12-02T08:00:00Z',
      period: [
        metric({ metric: 'paying_companies' }),
        metric({ metric: 'event_attendance_rate', unit: 'ratio', value: 0.5 }),
        metric({ metric: 'engaged_verified_students' }),
      ],
      current: [metric({ metric: 'verified_clubs' })],
      active_students_weekly: [],
    };
    const { period, current } = homeKpis(metrics);
    expect(period.map((m) => m.metric)).toEqual([
      'engaged_verified_students',
      'event_attendance_rate',
    ]);
    expect(current.map((m) => m.metric)).toEqual(['verified_clubs']);
  });

  it('dönem seçimi: 30 gün adressiz, diğerleri başlangıçla; yanıtın aralığı hazır seçime denk mi', () => {
    expect(presetHref(30, TODAY)).toBe(ADMIN_PATHS.home);
    expect(presetHref(7, TODAY)).toEqual({
      pathname: ADMIN_PATHS.home,
      query: { baslangic: '2026-11-26' },
    });
    expect(activePreset({ from: '2026-11-03', to: TODAY }, TODAY)).toBe(30);
    expect(activePreset({ from: '2026-11-26', to: TODAY }, TODAY)).toBe(7);
    expect(activePreset({ from: '2026-11-20', to: TODAY }, TODAY)).toBeNull();
    expect(activePreset({ from: '2026-10-26', to: '2026-11-01' }, TODAY)).toBeNull();
  });

  it('son 30 gün mü: adressiz ya da aynı aralık elle seçilmiş', () => {
    expect(isDefaultPeriod({}, TODAY)).toBe(true);
    expect(isDefaultPeriod({ from: '2026-11-03' }, TODAY)).toBe(true);
    expect(isDefaultPeriod({ from: '2026-11-03', to: TODAY }, TODAY)).toBe(true);
    expect(isDefaultPeriod({ from: '2026-11-26' }, TODAY)).toBe(false);
    expect(isDefaultPeriod({ to: '2026-12-01' }, TODAY)).toBe(false);
  });

  it('istek kimliği yalnız urn:koro:request biçiminden', () => {
    expect(requestIdOf('urn:koro:request:abc123')).toBe('abc123');
    expect(requestIdOf('https://example.test/x')).toBeUndefined();
    expect(requestIdOf(undefined)).toBeUndefined();
  });
});

describe('genel bakış bölümleri (WEB-102)', () => {
  it('ilk iş ve eylemi tek bağlantıdır, sonraki işler de süzgecini korur', async () => {
    const { unmount } = renderWithProviders(
      <PendingWork
        today={TODAY}
        initial={{ ...NONE, org_reviews: 3, tax_id_reviews: 0, club_claims: 1 }}
        kvkkSecondApprovalOnly={false}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]!.textContent).toContain('3 kuruluş başvurusu inceleme bekliyor');
    expect(links[0]!.textContent).toContain(H.pending.open.orgReviews);
    expect(links[0]!.getAttribute('href')).toBe(`${ADMIN_PATHS.orgs}?durum=pending_review`);
    expect(links[1]!.getAttribute('href')).toBe(`${ADMIN_PATHS.clubClaims}?durum=pending`);
    expect(screen.queryByText(H.pending.open.taxIdReviews)).toBeNull();
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(links[0]);
    await user.tab();
    expect(document.activeElement).toBe(links[1]);
    unmount();
    renderWithProviders(
      <PendingWork
        today={TODAY}
        initial={{ ...NONE, org_reviews: 0 }}
        kvkkSecondApprovalOnly={false}
      />,
    );
    expect(screen.getByText(H.pending.none)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sayılmayan kuyruk için boş liste mesajı göstermez', () => {
    const { container } = renderWithProviders(
      <PendingWork today={TODAY} initial={NONE} kvkkSecondApprovalOnly={false} />,
    );
    expect(container.textContent).toBe('');
  });

  it('İngilizcede tekil ve çoğul işlerin sayısı ve bağlantısı korunur', () => {
    renderWithProviders(
      <PendingWork
        today={TODAY}
        initial={{ ...NONE, student_documents: 1, content_reports: 2 }}
        kvkkSecondApprovalOnly={false}
      />,
      { locale: 'en' },
    );
    expect(screen.getByText('2 reports await review')).toBeTruthy();
    expect(screen.getByText('1 student document awaits review')).toBeTruthy();
    expect(
      screen
        .getByText(en.admin.home.pending.open.studentDocuments)
        .closest('a')
        ?.getAttribute('href'),
    ).toBe(ADMIN_PATHS.eduVerifications);
  });

  it('dönem seçici yalnız dönem ölçümlerinde, tanımlar dokunarak açılır', async () => {
    await draw(
      <HomeKpis
        today={TODAY}
        metrics={{
          from: '2026-11-03',
          to: TODAY,
          as_of: '2026-12-02T08:00:00Z',
          period: [
            metric({ metric: 'engaged_verified_students', suppressed: true, value: null }),
            metric({ metric: 'event_attendance_rate', unit: 'ratio', value: 0.755 }),
          ],
          current: [metric({ metric: 'verified_active_students', value: 860 })],
          active_students_weekly: [],
        }}
      />,
    );
    const region = screen.getByRole('region', { name: H.kpis.title });
    expect(region.querySelectorAll('dt')).toHaveLength(3);
    expect(within(region).getByText(H.kpis.suppressed)).toBeTruthy();
    expect(within(region).getByText('%75,5')).toBeTruthy();
    expect(within(region).getByText('860')).toBeTruthy();
    const period = within(region).getByRole('group', { name: H.kpis.period });
    const current = within(region).getByRole('group', { name: H.kpis.current });
    expect(within(period).getByRole('button', { name: /Son 30 gün/ })).toBeTruthy();
    expect(within(current).queryByRole('button', { name: /Son 30 gün/ })).toBeNull();
    expect(within(period).getByText(/Kasım.*Aralık 2026/)).toBeTruthy();
    expect(within(current).getByText(H.kpis.names.verified_active_students)).toBeTruthy();
    const user = userEvent.setup();
    await user.click(within(current).getByRole('button'));
    const info = await screen.findByRole('dialog');
    expect(within(info).getByText(H.kpis.help.verified_active_students)).toBeTruthy();
    expect(within(info).queryByText(H.kpis.help.event_attendance_rate)).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    // Açıklama paragrafı yok.
    expect(region.querySelector('p')).toBeNull();
  });

  it('dönem seçici: düğmede geçerli dönem', async () => {
    await draw(<RangeMenu range={{ from: '2026-11-03', to: TODAY }} today={TODAY} />);
    const button = screen.getByRole('button');
    expect(button.textContent).toBe('Son 30 gün');
    expect(button.getAttribute('aria-label')).toBe('Ölçüm dönemi: Son 30 gün');
  });

  it('uyarılar: yoksa bölüm yok; varsa metin ve bağlantı', async () => {
    const { container, unmount } = await draw(<HomeAlerts alerts={[]} />);
    expect(container.textContent).toBe('');
    unmount();
    await draw(
      <HomeAlerts
        alerts={[
          {
            kind: 'failingSources',
            count: 3,
            href: '/admin/x',
          },
        ]}
      />,
    );
    const region = screen.getByRole('region', { name: H.alerts.title });
    expect(within(region).getByText('3 etkinlik kaynağı hata veriyor')).toBeTruthy();
    expect(within(region).getByRole('link', { name: H.alerts.open }).getAttribute('href')).toBe(
      '/admin/x',
    );
  });

  it('bölüm hatası: "Yüklenemedi.", aynı sayfaya tekrar dene, istek kimliği', async () => {
    await draw(<HomeSectionError requestId="abc123" />);
    expect(screen.getByText(H.error.message)).toBeTruthy();
    expect(screen.getByRole('link', { name: H.error.retry }).getAttribute('href')).toBe(
      ADMIN_PATHS.home,
    );
    expect(screen.getByText('İstek kimliği: abc123')).toBeTruthy();
  });
});

describe('dört sayının altındaki cümleler (WEB-198)', () => {
  const kpis = (period: MetricDTO[], current: MetricDTO[]) =>
    draw(
      <HomeKpis
        today={TODAY}
        metrics={{
          from: '2026-11-03',
          to: TODAY,
          as_of: '2026-12-02T08:00:00Z',
          period,
          current,
          active_students_weekly: [],
        }}
      />,
    );
  const rate = (over: Partial<MetricDTO>) =>
    metric({ metric: 'event_attendance_rate', unit: 'ratio', ...over });

  it('pay ve payda yazılır; aktif öğrenci ve kulüp kendi listesine gider', async () => {
    await kpis(
      [engaged(318), rate({ numerator: 806, denominator: 1240, value: 0.65 })],
      [students(), clubs()],
    );
    for (const text of [
      H.kpis.context.engaged,
      '1.240 kayıttan 806 giriş',
      'Doğrulanmış 2.140 öğrenciden',
      '273 kulüpten',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href(H.kpis.names.verified_active_students)).toBe(ADMIN_PATHS.users);
    expect(href(H.kpis.names.verified_clubs)).toBe(`${ADMIN_PATHS.orgs}?tur=club`);
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('pay ya da payda gizliyse cümle yok, görünen terim de yazılmaz', async () => {
    const { container } = await kpis(
      [rate({ numerator: null, denominator: 57, value: null, suppressed: true })],
      [students({ numerator: null, denominator: null, value: null, suppressed: true })],
    );
    expect(container.textContent).not.toMatch(/57|kayıttan|öğrenciden/);
    // Oranda "10’dan az" yüzde sanılırdı (WEB-197).
    const value = (name: string) =>
      screen.getByText(name).closest('dt')!.nextElementSibling!.textContent;
    expect(value(H.kpis.names.event_attendance_rate)).toBe('Gösterilmiyor');
    expect(value(H.kpis.names.verified_active_students)).toBe('10’dan az');
  });

  it('payda sıfırsa cümle yok', async () => {
    const { container } = await kpis(
      [rate({ numerator: 0, denominator: 0, value: null })],
      [clubs({ numerator: 0, denominator: 0, value: 0 })],
    );
    expect(container.textContent).not.toMatch(/kayıt|kulüpten/);
  });
});

describe('Öğrenciler ve Kulüpler (WEB-198)', () => {
  const S = H.charts.students;
  const C = H.charts.clubs;
  const charts = (
    current: MetricDTO[],
    stats: PlatformStats | null,
    period30: MetricDTO[] | null = [engaged(318)],
    weekly?: WeeklyCountDTO[],
  ) =>
    draw(
      <HomeCharts
        current={current}
        period30={{ ok: true, value: period30 }}
        stats={{ ok: true, value: stats }}
        weekly={weekly}
        today={TODAY}
      />,
    );
  const rowsOf = (region: HTMLElement) =>
    within(region)
      .getAllByRole('listitem')
      .map((li) => li.textContent);

  it('dört ve iki çubuk, cümleler, bağlantılar', async () => {
    await charts([students(), clubs()], platform(3120));
    const s = screen.getByRole('region', { name: S.title });
    expect(rowsOf(s)).toEqual([
      `${S.rows.accounts}3.120`,
      `${S.rows.verified}2.140`,
      `${S.rows.active}1.120`,
      `${S.rows.engaged}318`,
    ]);
    expect(s.textContent).toContain(
      '3.120 kişi öğrenci olarak kaydoldu. Doğrulanmış 2.140 öğrencinin 1.120 tanesi son 30 günde Koro’yu açtı.',
    );
    expect(within(s).getByRole('link', { name: S.open }).getAttribute('href')).toBe(
      ADMIN_PATHS.users,
    );
    const c = screen.getByRole('region', { name: C.title });
    expect(rowsOf(c)).toEqual([`${C.rows.total}273`, `${C.rows.approved}41`]);
    expect(c.textContent).toContain('273 kulüpten 41 tanesinin yönetimi onaylı.');
    expect(c.textContent).toContain(
      'Kulüplerin ve üniversitelerin yayında 22 yaklaşan etkinliği var.',
    );
    expect(within(c).getByRole('link', { name: C.open }).getAttribute('href')).toBe(
      `${ADMIN_PATHS.orgs}?tur=club`,
    );
  });

  it('10’un altı: sayı HTML’de yok, çubuk hep aynı boyda, cümle yazılmaz', async () => {
    const markup = async (accounts: number) => {
      const { container, unmount } = await charts(
        [students({ numerator: null, denominator: null, value: null, suppressed: true })],
        platform(accounts),
        [engaged(null)],
      );
      const region = screen.getByRole('region', { name: S.title });
      expect(rowsOf(region)).toEqual(
        [S.rows.accounts, S.rows.verified, S.rows.active, S.rows.engaged].map(
          (name) => `${name}10’dan az`,
        ),
      );
      expect(region.textContent).not.toContain('kaydoldu.');
      // React'in ürettiği kimlikler çizimden çizime değişir.
      const html = container.innerHTML.replace(/_r_[^"]*/g, '');
      unmount();
      return html;
    };
    // 3 ile 9 arasında tek bir harf fark yok: gizli sayı hiçbir yerden okunamaz.
    expect(await markup(3)).toBe(await markup(9));
  });

  it('gizli aktif öğrenci: görünen satırlar kalır, cümle yok', async () => {
    await charts([students({ numerator: null, value: null, suppressed: true })], platform(60), []);
    const region = screen.getByRole('region', { name: S.title });
    // 60 kaydolan < 2.140 doğrulanmış: çelişen satır da çizilmez.
    expect(rowsOf(region)).toEqual([`${S.rows.verified}2.140`, `${S.rows.active}10’dan az`]);
    expect(region.textContent).not.toMatch(/tanesi|hiçbiri|tamamı/);
  });

  it('payda gizliyken payı 0 gelse de üstteki kutuyla aynı: 10’dan az', () => {
    const { rows, summary } = studentChart(
      [students({ numerator: 0, denominator: null, value: 0, suppressed: true })],
      [],
      platform(12),
    );
    expect(rows.map(({ key, count }) => [key, count.tur])).toEqual([
      ['accounts', 'tam'],
      ['verified', 'esikAlti'],
      ['active', 'esikAlti'],
    ]);
    expect(summary).toBeNull();
  });

  it('doğrulanmış öğrenci kaydolandan çoksa kaydolan satırı ve cümlesi yok', () => {
    const chart = studentChart(
      [students({ numerator: 30, denominator: 55, value: 30 })],
      [engaged(12)],
      platform(40),
    );
    expect(chart.rows.map(({ key }) => key)).toEqual(['verified', 'active', 'engaged']);
    expect(chart.summary).toEqual({ accounts: null, verified: 55, active: 30 });
  });

  it.each([
    [0, 0, S.noneVerified],
    [0, 24, 'Doğrulanmış 24 öğrencinin hiçbiri son 30 günde Koro’yu açmadı.'],
    [24, 24, 'Doğrulanmış 24 öğrencinin tamamı son 30 günde Koro’yu açtı.'],
  ])('uç değerler: %i / %i', async (active, verified, sentence) => {
    await charts(
      [students({ numerator: active, denominator: verified, value: active })],
      platform(80),
    );
    expect(screen.getByRole('region', { name: S.title }).textContent).toContain(sentence);
  });

  it('boş: öğrenci ve kulüp yokken grafik yerine tek cümle, kulüp eklenebilir', async () => {
    await charts(
      [
        students({ numerator: 0, denominator: 0, value: 0 }),
        clubs({ numerator: 0, denominator: 0, value: 0 }),
      ],
      platform(0, 0),
      [engaged(0)],
    );
    expect(screen.getByText(S.empty)).toBeTruthy();
    expect(screen.getByText(C.empty)).toBeTruthy();
    expect(screen.getByText('Yayında yaklaşan etkinlik yok.')).toBeTruthy();
    expect(screen.getByRole('link', { name: C.add }).getAttribute('href')).toBe(
      ADMIN_PATHS.newClub,
    );
    expect(screen.queryByRole('figure')).toBeNull();
  });

  it('yetki dışı istatistik (Go 403): kaydolan satırı ve etkinlik cümlesi yok', async () => {
    await charts([students(), clubs()], null);
    expect(rowsOf(screen.getByRole('region', { name: S.title }))).toHaveLength(3);
    expect(screen.queryByText(/yaklaşan/)).toBeNull();
  });
});

describe('yönetim ana sayfası, ikinci dilim (WEB-202)', () => {
  const W = H.charts.weekly;
  /** 2 Aralık 2026 çarşamba: bu haftanın pazartesisi 30 Kasım, ilk hafta 14 Eylül. */
  const week = (weekStart: string, count: number | null): WeeklyCountDTO => ({
    week_start: weekStart,
    day: weekStart,
    count,
    suppressed: count === null,
  });
  const WEEKLY = [
    week('2026-09-21', null),
    week('2026-09-28', 640),
    week('2026-10-05', 710),
    // 12–25 Ekim ölçülmedi.
    week('2026-10-26', 820),
    week('2026-11-02', 900),
    week('2026-11-30', 1118),
  ];
  const draw12 = (weekly?: WeeklyCountDTO[], stats = platform(3120, 22, 17)) =>
    draw(
      <HomeCharts
        current={[students(), clubs()]}
        period30={{ ok: true, value: [engaged(318)] }}
        stats={{ ok: true, value: stats }}
        weekly={weekly}
        today={TODAY}
      />,
    );

  it('son 30 günde etkinlik yapan kulüp: üçüncü çubuk ve tanımı; Go vermezse ikisi de yok', async () => {
    const C = H.charts.clubs;
    const { unmount } = await draw12();
    let card = screen.getByRole('region', { name: C.title });
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([`${C.rows.total}273`, `${C.rows.approved}41`, `${C.rows.held}17`]);
    expect(within(card).getByText(C.scope)).toBeTruthy();
    unmount();
    await draw12(undefined, platform(3120));
    card = screen.getByRole('region', { name: C.title });
    expect(within(card).getAllByRole('listitem')).toHaveLength(2);
    expect(within(card).queryByText(C.scope)).toBeNull();
  });

  it('12 hafta takvime yerleşir: ölçülmeyen ve gizli hafta 0 değildir, çizgi orada kesilir', () => {
    const chart = weeklyChart(WEEKLY, TODAY)!;
    expect(chart.weeks.map((w) => w.weekStart).slice(0, 2)).toEqual(['2026-09-14', '2026-09-21']);
    expect(chart.weeks.map((w) => (w.kind === 'count' ? w.count : w.kind))).toEqual([
      'none',
      'hidden',
      640,
      710,
      'none',
      'none',
      820,
      900,
      'none',
      'none',
      'none',
      1118,
    ]);
    expect(weekSegments(chart.weeks)).toEqual([
      [
        { x: 2, y: 640 },
        { x: 3, y: 710 },
      ],
      [
        { x: 6, y: 820 },
        { x: 7, y: 900 },
      ],
      [{ x: 11, y: 1118 }],
    ]);
    expect(chart).toMatchObject({ now: 1118, first: { count: 640, weeksAgo: 9 } });
    // Pazar da aynı haftadadır, pazartesi yeni haftadır.
    expect(weeklyChart(WEEKLY, '2026-12-06')!.weeks.at(-1)!.weekStart).toBe('2026-11-30');
    expect(weeklyChart(WEEKLY, '2026-12-07')!.weeks.at(-1)!.weekStart).toBe('2026-12-07');
  });

  it('cümle, çizgi, taralı hafta ve tablo aynı şeyi söyler', async () => {
    const { container } = await draw12(WEEKLY);
    const card = screen.getByRole('region', { name: W.title });
    expect(card.textContent).toContain(
      'Bu hafta 1.118 aktif öğrenci var. 9 hafta önce 640 öğrenci vardı.',
    );
    expect(within(card).getByRole('img').getAttribute('aria-label')).toBe(
      'Çizgi grafik. Son 12 haftanın sayıları tabloda.',
    );
    expect(card.querySelectorAll('path[stroke-width="2"]')).toHaveLength(2);
    expect(card.querySelectorAll('[data-esik-alti]')).toHaveLength(1);
    expect(within(card).getByText(W.gaps)).toBeTruthy();
    const rows = within(card).getAllByRole('row', { hidden: true }).slice(1);
    expect(rows.map((row) => [...row.children].map((el) => el.textContent))).toEqual([
      ['14 Eylül haftası', W.none],
      ['21 Eylül haftası', '10’dan az'],
      ['28 Eylül haftası', '640'],
      ['5 Ekim haftası', '710'],
      ['12 Ekim haftası', W.none],
      ['19 Ekim haftası', W.none],
      ['26 Ekim haftası', '820'],
      ['2 Kasım haftası', '900'],
      ['9 Kasım haftası', W.none],
      ['16 Kasım haftası', W.none],
      ['23 Kasım haftası', W.none],
      ['Bu hafta', '1.118'],
    ]);
    expect(container.innerHTML).not.toContain('style=');
  });

  it('dörtten az ölçümde ya da çizilecek iki sayı yokken kart yok; bu hafta gizliyse cümle yok', async () => {
    expect(weeklyChart(WEEKLY.slice(-3), TODAY)).toBeNull();
    expect(weeklyChart(undefined, TODAY)).toBeNull();
    const hidden = ['2026-11-09', '2026-11-16', '2026-11-23'].map((w) => week(w, null));
    expect(weeklyChart([...hidden, week('2026-11-30', 12)], TODAY)).toBeNull();
    await draw12([
      week('2026-11-09', 14),
      week('2026-11-16', 12),
      ...hidden.slice(2),
      week('2026-11-30', null),
    ]);
    const card = screen.getByRole('region', { name: W.title });
    expect(card.textContent).not.toMatch(/Bu hafta \d|öğrenci var/);
    expect(card.querySelectorAll('[data-esik-alti]')).toHaveLength(2);
  });

  it('en eskisi kaç gündür bekliyor: Istanbul günü; zaman yoksa cümle yok', () => {
    expect(waitingDays('2026-11-26T09:00:00Z', TODAY)).toBe(6);
    // 1 Aralık 21:30 UTC, Istanbul'da 2 Aralık.
    expect(waitingDays('2026-12-01T21:30:00Z', TODAY)).toBe(0);
    expect(waitingDays('2026-12-02T23:00:00Z', TODAY)).toBe(0);
    expect(waitingDays(null, TODAY)).toBeNull();
    expect(waitingDays('?', TODAY)).toBeNull();

    renderWithProviders(
      <PendingWork
        today={TODAY}
        initial={{
          ...NONE,
          org_reviews: 14,
          club_claims: 1,
          content_reports: 2,
          student_documents: 3,
          oldest_waiting_at: {
            ...NONE.oldest_waiting_at,
            org_reviews: '2026-11-26T09:00:00Z',
            club_claims: '2026-11-29T09:00:00Z',
            student_documents: '2026-12-02T06:00:00Z',
          },
        }}
        kvkkSecondApprovalOnly={false}
        ingestPending={4}
      />,
    );
    const texts = screen.getAllByRole('link').map((a) => a.textContent);
    expect(texts[0]).toContain('14 kuruluş başvurusu inceleme bekliyorEn eskisi 6 gündür bekliyor');
    expect(texts[1]).toContain('inceleme bekliyor3 gündür bekliyor');
    // Sayı var ama zaman yok (şikâyetin tarafı olan okur): yalnız sayı.
    expect(texts[2]).toContain('2 şikâyet inceleme bekliyorŞikâyetleri incele');
    expect(texts[3]).toContain('En eskisi bugün geldi');
    expect(texts[4]).toContain(`4 etkinlik onay bekliyor${H.pending.open.ingestQueue}`);
  });
});
