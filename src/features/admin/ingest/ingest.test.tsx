// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type {
  AdminImportedEventDTO,
  ImportedClubDTO,
  IngestSourceDetailDTO,
} from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { adminNavGroups } from '../nav';
import { ImportedClubList } from './components/imported-club-list';
import { ImportedEventAdminList } from './components/imported-event-admin-list';
import {
  RunSourceNow,
  SourceRuns,
  SourceSettings,
  SourceSummary,
} from './components/source-detail';
import { sourceBadges } from './list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const { navigationMock } = await import('@/test/navigation-mock');
const T = tr.admin.ingest;
const SRC = '0190a000-0000-7000-8000-0000000092s1';
const EV = '0190a000-0000-7000-8000-0000000092e1';
const CLUB = '0190a000-0000-7000-8000-0000000092c1';

const SOURCE: IngestSourceDetailDTO = {
  id: SRC,
  kind: 'events',
  adapter: 'htmlpage',
  url: 'https://kulup.ornek.edu.tr/etkinlikler',
  host: 'kulup.ornek.edu.tr',
  label: 'Robotik kulübü etkinlikleri',
  university_id: '0190a000-0000-7000-8000-0000000092u1',
  interval_hours: 6,
  enabled: false,
  health: 'paused',
  month_calls: 0,
  paused_reason: 'failures',
  fail_count: 5,
  zero_yield_runs: 0,
  last_error: 'http_503',
  created_at: '2026-11-11T09:00:00Z',
  updated_at: '2026-11-12T09:00:00Z',
  runs: [
    {
      id: 'r1',
      started_at: '2026-11-12T08:00:00Z',
      finished_at: '2026-11-12T08:00:05Z',
      outcome: 'http_error',
      http_status: 503,
      bytes: 0,
      found: 0,
      created: 0,
      updated: 0,
      rejected: 0,
      input_tokens: 0,
      output_tokens: 0,
    },
  ],
};

describe('kaynak rozetleri', () => {
  it('durum, kapalılık nedeni, hata, getirisiz koşu, son hata; sıfırlar yok', () => {
    expect(sourceBadges(SOURCE)).toEqual([
      { key: 'disabled' },
      { key: 'paused', reason: 'failures' },
      { key: 'failures', count: 5 },
      { key: 'lastError', code: 'http_503' },
    ]);
    expect(
      sourceBadges({ enabled: true, fail_count: 0, zero_yield_runs: 3 }).map((b) => b.key),
    ).toEqual(['enabled', 'zeroYield']);
  });

  it('gezinme: etkinlik toplama grubu (07 §3.4) yalnız platform yöneticisinde', () => {
    const keys = (roles: string[]) =>
      adminNavGroups(roles)
        .groups.flatMap((g) => g.items)
        .map((i) => i.key);
    expect(keys(['platform_admin'])).toEqual(
      expect.arrayContaining(['ingestQueue', 'ingestSources', 'ingestRuns']),
    );
    expect(keys(['moderator', 'support', 'dpo'])).not.toContain('ingestSources');
    expect(keys(['moderator', 'support', 'dpo'])).not.toContain('ingestQueue');
  });
});

describe('kaynak ayrıntısı', () => {
  it('özet rozetleri ve son koşu; kapalı kaynakta "şimdi çalıştır" yok', () => {
    renderWithProviders(
      <>
        <SourceSummary source={SOURCE} />
        <RunSourceNow source={SOURCE} />
        <SourceRuns runs={SOURCE.runs} />
      </>,
    );
    expect(screen.getByText('Duraklatıldı: art arda hata')).toBeTruthy();
    expect(screen.getByText('5 art arda hata')).toBeTruthy();
    expect(screen.getByText('Son hata: http_503')).toBeTruthy();
    expect(screen.getByText(T.detail.run.disabled)).toBeTruthy();
    expect(screen.queryByRole('button', { name: T.detail.run.submit })).toBeNull();
    const runs = screen.getByRole('table');
    expect(within(runs).getByText(/HTTP hatası · HTTP 503/)).toBeTruthy();
  });

  it('ayarlar: aç + aralık gönderilir, Idempotency-Key; sonra sayfa yenilenir', async () => {
    const seen: { body: unknown; key: string | null }[] = [];
    server.use(
      http.post(`*/api/v1/admin/ingest/sources/${SRC}/settings`, async ({ request }) => {
        seen.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
        return HttpResponse.json({ ...SOURCE, enabled: true, paused_reason: undefined });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<SourceSettings source={SOURCE} />);
    await user.click(screen.getByRole('checkbox', { name: T.detail.settings.enabled }));
    const interval = screen.getByRole('spinbutton', { name: T.detail.settings.interval });
    await user.clear(interval);
    await user.type(interval, '12');
    await user.click(screen.getByRole('button', { name: T.detail.settings.submit }));
    expect(await screen.findByText(T.detail.settings.saved)).toBeTruthy();
    expect(seen).toEqual([
      { body: { enabled: true, interval_hours: 12 }, key: expect.any(String) },
    ]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('tek seferlik kaynakta aralık alanı yok, yalnız enabled gönderilir; açık kaynakta şimdi çalıştır (202)', async () => {
    const seen: unknown[] = [];
    let ran = 0;
    server.use(
      http.post(`*/api/v1/admin/ingest/sources/${SRC}/settings`, async ({ request }) => {
        seen.push(await request.json());
        return HttpResponse.json(SOURCE);
      }),
      http.post(`*/api/v1/admin/ingest/sources/${SRC}/run`, () => {
        ran += 1;
        return HttpResponse.json(SOURCE, { status: 202 });
      }),
    );
    const once = { ...SOURCE, interval_hours: 0, enabled: true, paused_reason: undefined };
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <SourceSettings source={once} />
        <RunSourceNow source={once} />
      </>,
    );
    expect(screen.queryByRole('spinbutton')).toBeNull();
    await user.click(screen.getByRole('button', { name: T.detail.settings.submit }));
    await screen.findByText(T.detail.settings.saved);
    expect(seen).toEqual([{ enabled: true }]);
    await user.click(screen.getByRole('button', { name: T.detail.run.submit }));
    expect(await screen.findByText(T.detail.run.queued)).toBeTruthy();
    expect(ran).toBe(1);
  });
});

const EVENT: AdminImportedEventDTO = {
  id: EV,
  kind: 'imported',
  label: 'Otomatik toplandı',
  title: 'Kariyer söyleşisi',
  starts_at: '2026-12-01T12:00:00Z',
  all_day: false,
  category: 'talk',
  source_url: 'https://ornek.edu.tr/e/1',
  source_host: 'ornek.edu.tr',
  university_id: '0190a000-0000-7000-8000-0000000092u1',
  status: 'hidden',
  hidden_reason: 'removal_request',
  evidence: '1 Aralık 15.00 Kariyer söyleşisi',
  confidence: 0.82,
  expires_at: '2026-12-08T12:00:00Z',
  last_seen_at: '2026-11-12T08:00:00Z',
  created_at: '2026-11-11T08:00:00Z',
  source_id: SRC,
};

describe('toplanan etkinlikler (yönetim)', () => {
  it('kaldırma isteğiyle gizlenen kayıt: rozet, kanıt, geri aç; sil onay ister', async () => {
    const statuses: unknown[] = [];
    let deleted = 0;
    server.use(
      http.post(`*/api/v1/admin/ingest/imported-events/${EV}/status`, async ({ request }) => {
        statuses.push(await request.json());
        return HttpResponse.json({ ...EVENT, status: 'imported' });
      }),
      http.delete(`*/api/v1/admin/ingest/imported-events/${EV}`, () => {
        deleted += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <ImportedEventAdminList params={{ status: 'hidden' }} first={{ items: [EVENT] }} />,
    );
    const row = screen.getByRole('article', { name: 'Kariyer söyleşisi' });
    expect(within(row).getByText(T.hiddenReasons.removal_request)).toBeTruthy();
    expect(within(row).getByText('1 Aralık 15.00 Kariyer söyleşisi')).toBeTruthy();
    expect(within(row).getByText(/Güven: %82/)).toBeTruthy();
    expect(within(row).queryByRole('button', { name: T.events.hide })).toBeNull();
    await user.click(within(row).getByRole('button', { name: T.events.restore }));
    await vi.waitFor(() => expect(statuses).toEqual([{ status: 'imported' }]));
    await user.click(within(row).getByRole('button', { name: T.events.delete }));
    expect(within(row).getByText(T.events.deleteConfirm)).toBeTruthy();
    expect(deleted).toBe(0);
    await user.click(within(row).getByRole('button', { name: new RegExp(T.events.delete) }));
    await vi.waitFor(() => expect(deleted).toBe(1));
  });
});

const CLUB_ROW: ImportedClubDTO = {
  club_id: CLUB,
  name: 'Dans Topluluğu',
  slug: 'dans',
  university_id: '0190a000-0000-7000-8000-0000000092u1',
  needs_review: true,
  source_category: 'Sosyal Bilimler',
  first_seen_at: '2026-11-11T08:00:00Z',
  last_seen_at: '2026-11-12T08:00:00Z',
};

describe('listelerden gelen kulüpler', () => {
  it('inceleme bekleyen kulüp: kuruluş sayfasına bağlantı, "kategori incelendi" (204)', async () => {
    let reviewed = 0;
    server.use(
      http.post(`*/api/v1/admin/ingest/clubs/${CLUB}/reviewed`, () => {
        reviewed += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <ImportedClubList params={{ needs_review: 'true' }} first={{ items: [CLUB_ROW] }} />,
    );
    expect(screen.getByRole('link', { name: 'Dans Topluluğu' }).getAttribute('href')).toBe(
      `/admin/kuruluslar/${CLUB}`,
    );
    expect(screen.getByText(T.clubs.needsReview)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: T.clubs.markReviewed }));
    await vi.waitFor(() => expect(reviewed).toBe(1));
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });
});
