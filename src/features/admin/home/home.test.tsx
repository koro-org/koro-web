// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAdminQueryAuditEventsUrl } from '@/lib/api/generated/endpoints/audit/audit';
import { getAdminGetIngestSummaryUrl } from '@/lib/api/generated/endpoints/ingest/ingest';
import { getAdminGetProductMetricsUrl } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { getGetAdminQueuesUrl } from '@/lib/api/generated/endpoints/stats/stats';
import type {
  AuditEventDTO,
  MetricDTO,
  ProductMetricsDTO,
  QueueStats,
} from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { ADMIN_PATHS } from '@/lib/routes';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import type { PlatformRole } from '../roles';
import {
  activePreset,
  homeAlerts,
  homeKpis,
  pendingBoxes,
  presetHref,
  RECENT_ROWS,
  recentRows,
  recentSearch,
  requestIdOf,
} from './home';

const { read, context } = vi.hoisted(() => ({ read: vi.fn(), context: vi.fn() }));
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

const { HomeAlerts, HomeKpis, RangeMenu, RecentActivity, HomeSectionError } =
  await import('./components/home-sections');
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

const audit = (over: Partial<AuditEventDTO>): AuditEventDTO => ({
  event_id: crypto.randomUUID(),
  action: 'orgs.org.verify',
  outcome: 'success',
  actor: { display: 'Ayşe Yönetici', user_id: crypto.randomUUID() },
  occurred_at: '2026-12-02T08:00:00Z',
  ...over,
});

describe('yönetim açılışı', () => {
  async function open(
    roles: PlatformRole[],
    queues: QueueStats | ApiError,
    ingest?: number | ApiError,
    history: AuditEventDTO[] | ApiError = [],
  ) {
    context.mockResolvedValue({ roles });
    read.mockReset().mockImplementation(async (url: string) => {
      if (url === getGetAdminQueuesUrl()) {
        if (queues instanceof ApiError) throw queues;
        return { status: 200, data: queues };
      }
      if (url === getAdminQueryAuditEventsUrl()) {
        if (history instanceof ApiError) throw history;
        return { status: 200, data: { items: history } };
      }
      if (url === getAdminGetProductMetricsUrl()) throw new ApiError(403, null);
      if (url === getAdminGetIngestSummaryUrl() && ingest !== undefined) {
        if (ingest instanceof ApiError) throw ingest;
        return {
          status: 200,
          data: { pending_review: ingest, sources: { failing: 0, silent: 0 } },
        };
      }
      throw new Error(url);
    });
    return draw(<Page params={Promise.resolve({ locale })} searchParams={Promise.resolve({})} />);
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
    expect(screen.queryByText(H.pending.none)).toBeNull();
    expect(screen.queryByRole('region', { name: H.pending.title })).toBeNull();
  });

  it('yönetici özetinde yalnız izinli eylem metni kalır, aynı işlem ayrı satırlarda görünür', async () => {
    const rows = [
      audit({ action: 'identity.session.create' }),
      audit({ action: 'audit.event.list' }),
      audit({ action: 'identity.session.create' }),
    ];
    await open(['platform_admin'], NONE, 0, rows);
    const section = screen.getByRole('region', { name: H.recent.title });
    expect(within(section).getAllByText('Oturum açıldı')).toHaveLength(2);
    expect(within(section).getAllByRole('listitem')).toHaveLength(2);
    expect(section.innerHTML).not.toContain('identity.session.create');
    expect(section.innerHTML).not.toContain('Ayşe Yönetici');
  });

  it('son işlemler yüklenemezse hata metni ve tekrar deneme görünür, istek kimliği görünmez', async () => {
    await open(
      ['dpo'],
      NONE,
      undefined,
      new ApiError(503, { instance: 'urn:koro:request:privateID' }),
    );
    const section = screen.getByRole('region', { name: H.recent.title });
    expect(within(section).getByText(H.error.message)).toBeTruthy();
    expect(within(section).getByRole('link', { name: H.error.retry })).toBeTruthy();
    expect(section.innerHTML).not.toContain('privateID');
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
      expect(screen.getByText('1 KVKK başvurusu işlem bekliyor')).toBeTruthy();
      expect(screen.getByRole('region', { name: H.recent.title })).toBeTruthy();
      expect(read).toHaveBeenCalledWith(
        getAdminQueryAuditEventsUrl(),
        expect.objectContaining({ method: 'POST' }),
      );
    } else {
      expect(screen.queryByRole('region', { name: H.recent.title })).toBeNull();
      expect(read).toHaveBeenCalledTimes(1);
      expect(read.mock.calls.map(([url]) => url)).not.toContain(getAdminQueryAuditEventsUrl());
    }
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

  it('son işlemler: son 7 gün gövdede, panonun kendi aramaları ayıklanır, en çok 8 satır', () => {
    expect(recentSearch(TODAY)).toEqual({
      occurred_from: '2026-11-26',
      occurred_to: TODAY,
      limit: 25,
    });
    const items = [
      audit({ action: 'audit.event.list' }),
      ...Array.from({ length: 10 }, () => audit({})),
    ];
    const rows = recentRows(items);
    expect(rows).toHaveLength(RECENT_ROWS);
    expect(rows.some((r) => r.action === 'audit.event.list')).toBe(false);
    expect(Object.keys(rows[0]!).sort()).toEqual(['action', 'occurred_at', 'outcome']);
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
      <PendingWork initial={{ ...NONE, org_reviews: 0 }} kvkkSecondApprovalOnly={false} />,
    );
    expect(screen.getByText(H.pending.none)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sayılmayan kuyruk için boş liste mesajı göstermez', () => {
    const { container } = renderWithProviders(
      <PendingWork initial={NONE} kvkkSecondApprovalOnly={false} />,
    );
    expect(container.textContent).toBe('');
  });

  it('İngilizcede tekil ve çoğul işlerin sayısı ve bağlantısı korunur', () => {
    renderWithProviders(
      <PendingWork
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
    expect(within(region).getByText('3 toplama kaynağı hata veriyor')).toBeTruthy();
    expect(within(region).getByRole('link', { name: H.alerts.open }).getAttribute('href')).toBe(
      '/admin/x',
    );
  });

  it.each([
    [
      'tr',
      tr.admin.home.recent,
      'Etkinlik kaydı oluşturuldu',
      'Oturum açıldı',
      '1 saat önce',
      'İşlem tamamlandı',
    ],
    [
      'en',
      en.admin.home.recent,
      'Event registration created',
      'Signed in',
      '1 hour ago',
      'Action completed',
    ],
  ] as const)(
    '%s son işlemler yalnız işlem, sonuç ve zamandan oluşur',
    async (language, labels, registration, signIn, time, fallback) => {
      locale = language;
      const rows = [
        audit({
          action: 'events.registration.create',
          ip: '203.0.113.7',
          metadata: { note: 'privateNote' },
        }),
        audit({ action: 'identity.session.create', outcome: 'denied', actor: {} }),
        audit({
          action: 'identity.session.create',
          outcome: 'failure',
          actor: { user_id: 'hiddenID' },
        }),
        audit({ action: 'identity.session.create' }),
        audit({ action: 'future.unknown' }),
      ];
      await draw(<RecentActivity rows={rows} now={new Date('2026-12-02T09:00:00Z')} />);
      const region = screen.getByRole('region', { name: labels.title });
      const items = within(region).getAllByRole('listitem');
      expect(items).toHaveLength(rows.length);
      expect(items[0]!.textContent).toContain(registration);
      expect(within(items[1]!).getByText(labels.outcomes.denied)).toBeTruthy();
      expect(items[1]!.textContent).not.toContain(signIn);
      expect(within(items[2]!).getByText(labels.outcomes.failure)).toBeTruthy();
      expect(items[2]!.textContent).not.toContain(signIn);
      expect(items[3]!.textContent).toContain(signIn);
      expect(items[4]!.textContent).toContain(fallback);
      expect(within(region).getAllByText(time)).toHaveLength(rows.length);
      expect(within(region).getByRole('link', { name: labels.all }).getAttribute('href')).toBe(
        ADMIN_PATHS.audit,
      );
      expect(
        region.querySelector(
          'code, details, summary, button, [title], [role="tooltip"], li svg, li a, li [aria-label], li [aria-describedby]',
        ),
      ).toBeNull();
      for (const row of rows) {
        expect(region.innerHTML).not.toContain(row.action);
        expect(region.innerHTML).not.toContain(row.event_id);
      }
      expect(region.innerHTML).not.toMatch(
        /Ayşe Yönetici|hiddenID|203\.0\.113\.7|privateNote|Bilinmeyen kullanıcı|Unknown user|kimin yaptığı|actor information/i,
      );
    },
  );

  it('son işlemler boşsa tek cümle', async () => {
    await draw(<RecentActivity rows={[]} />);
    expect(screen.getByText(H.recent.empty)).toBeTruthy();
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
