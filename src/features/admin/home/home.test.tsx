// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type {
  AuditEventDTO,
  MetricDTO,
  ProductMetricsDTO,
  QueueStats,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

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

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getFormatter: async () =>
    createFormatter({
      locale: 'tr',
      timeZone: 'Europe/Istanbul',
      now: new Date('2026-12-02T09:00:00Z'),
    }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { HomeAlerts, HomeKpis, RangeMenu, RecentActivity, HomeSectionError } =
  await import('./components/home-sections');
const { PendingWork } = await import('./components/pending-work');

const H = tr.admin.home;
const TODAY = '2026-12-02';

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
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
    expect(homeKpis(metrics).map((m) => m.metric)).toEqual([
      'engaged_verified_students',
      'verified_clubs',
      'event_attendance_rate',
    ]);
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
  });

  it('istek kimliği yalnız urn:koro:request biçiminden', () => {
    expect(requestIdOf('urn:koro:request:abc123')).toBe('abc123');
    expect(requestIdOf('https://example.test/x')).toBeUndefined();
    expect(requestIdOf(undefined)).toBeUndefined();
  });
});

describe('genel bakış bölümleri (WEB-102)', () => {
  it('bekleyen işler: kutu adı + sayı, filtrelenmiş listeye bağlantı; hepsi sıfırsa tek cümle', async () => {
    const { unmount } = renderWithProviders(
      <PendingWork
        initial={{ ...NONE, org_reviews: 3, tax_id_reviews: 0, club_claims: 1 }}
        kvkkSecondApprovalOnly={false}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]!.textContent).toBe(`${H.pending.orgReviews}3`);
    expect(links[0]!.getAttribute('href')).toBe(`${ADMIN_PATHS.orgs}?durum=pending_review`);
    expect(screen.queryByText(H.pending.taxIdReviews)).toBeNull();
    unmount();
    renderWithProviders(
      <PendingWork initial={{ ...NONE, org_reviews: 0 }} kvkkSecondApprovalOnly={false} />,
    );
    expect(screen.getByText(H.pending.none)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('ölçümler: kısa ad, tanım düğmesi, oran yüzde, bastırılmış değer', async () => {
    await draw(
      <HomeKpis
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
    expect(
      within(region).getByRole('button', {
        name: H.kpis.about.replace('{name}', H.kpis.names.verified_active_students),
      }),
    ).toBeTruthy();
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

  it('son işlemler: göreli zaman, yapan, eylem, yalnız başarısızda rozet; Tümü denetim kaydına', async () => {
    await draw(
      <RecentActivity
        rows={[
          audit({ action: 'orgs.org.verify' }),
          audit({ action: 'identity.user.suspend', outcome: 'denied', actor: {} }),
        ]}
        now={new Date('2026-12-02T09:00:00Z')}
      />,
    );
    const region = screen.getByRole('region', { name: H.recent.title });
    const items = within(region).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain('Ayşe Yönetici');
    expect(items[0]!.textContent).toContain('1 saat önce');
    expect(items[0]!.textContent).not.toContain(H.recent.outcomes.denied);
    expect(items[1]!.textContent).toContain(H.recent.system);
    expect(within(items[1]!).getByText(H.recent.outcomes.denied)).toBeTruthy();
    expect(within(region).getByRole('link', { name: H.recent.all }).getAttribute('href')).toBe(
      ADMIN_PATHS.audit,
    );
  });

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
