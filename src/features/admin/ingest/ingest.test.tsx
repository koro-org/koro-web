// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from '@/components/ui/toast';
import type {
  AdminImportedEventDTO,
  AdminIngestRunDTO,
  ImportedClubDTO,
  IngestRunDTO,
  IngestSourceDetailDTO,
  IngestSummaryDTO,
} from '@/lib/api/generated/model';
import { formatUsdMicros } from '@/lib/money';
import { MOVED_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { adminNavGroups, INGEST_RUNS_PATH } from '../nav';
import { ImportedClubList } from './components/imported-club-list';
import { IngestStrip } from './components/ingest-strip';
import { ReviewQueue, UNDO_MS } from './components/review-queue';
import { RunLog } from './components/run-log';
import { HealthBadge, LastProblem, SourceSettings, useKindLabel } from './components/source-detail';
import {
  confidenceLevel,
  decisionsFor,
  nextAfter,
  outcomeQuery,
  queueTabHref,
  QUEUE_STATUSES,
  runProblem,
  runsFrom,
  sourcePanelHref,
  spendNearCap,
  step,
} from './list';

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

const { navigationMock } = await import('@/test/navigation-mock');
const T = tr.admin.ingest;
const Q = T.queue;
const SRC = '0190a000-0000-7000-8000-0000000092a1';
const EV1 = '0190a000-0000-7000-8000-0000000101e1';
const EV2 = '0190a000-0000-7000-8000-0000000101e2';
const CLUB = '0190a000-0000-7000-8000-0000000092c1';
const UNI = '0190a000-0000-7000-8000-0000000092b1';
const norm = (s: string) => s.replace(/ | /g, ' ');

afterEach(() => {
  vi.useRealTimers();
});

// --- Saf kurallar ---

describe('toplama kuralları', () => {
  it('harcama tavanın %80’inde uyarı (tamsayı karşılaştırması), tavan yoksa yok', () => {
    expect(spendNearCap({ spend_usd_micros: 12_400_000, cap_usd_micros: 50_000_000 })).toBe(false);
    expect(spendNearCap({ spend_usd_micros: 40_000_000, cap_usd_micros: 50_000_000 })).toBe(true);
    expect(spendNearCap({ spend_usd_micros: 39_999_999, cap_usd_micros: 50_000_000 })).toBe(false);
    expect(spendNearCap({ spend_usd_micros: 5, cap_usd_micros: 0 })).toBe(false);
  });

  it('mikro dolar yalnız biçimlenir: $12,40 ve tam dolarda $50', () => {
    expect(norm(formatUsdMicros(12_403_456))).toBe('$12,40');
    expect(norm(formatUsdMicros(50_000_000))).toBe('$50');
    expect(norm(formatUsdMicros(1_234_560_000))).toBe('$1.234,56');
    expect(() => formatUsdMicros(1.5)).toThrow(RangeError);
  });

  it('kuyruk: sekmeler, kararlar ve gezinme', () => {
    expect(QUEUE_STATUSES[0]).toBe('pending_review');
    expect(queueTabHref('pending_review', SRC)).toEqual({
      pathname: '/admin/toplama/etkinlikler',
      query: { kaynak: SRC },
    });
    expect(queueTabHref('rejected').query).toEqual({ durum: 'rejected' });
    expect(decisionsFor({ status: 'pending_review' })).toEqual({
      positive: 'approve',
      negative: 'reject',
      skip: true,
    });
    expect(decisionsFor({ status: 'imported' })).toEqual({ negative: 'hide', skip: false });
    expect(decisionsFor({ status: 'hidden' }).positive).toBe('restore');
    // Kulübün kendi reddettiği kayıt (gerekçesiz) Go'da 409: onay düğmesi yok.
    expect(decisionsFor({ status: 'rejected' }).positive).toBeUndefined();
    expect(decisionsFor({ status: 'rejected', reject_reason: 'spam' }).positive).toBe('approve');
    expect(nextAfter(['a', 'b', 'c'], 'b')).toBe('c');
    expect(nextAfter(['a', 'b', 'c'], 'c')).toBe('b');
    expect(nextAfter(['a'], 'a')).toBeUndefined();
    expect(step(['a', 'b'], undefined, 1)).toBe('a');
    expect(step(['a', 'b'], 'a', 1)).toBe('b');
    expect(step(['a', 'b'], 'b', 1)).toBe('b');
    expect(step(['a', 'b'], 'b', -1)).toBe('a');
    expect([confidenceLevel(0.75), confidenceLevel(0.62), confidenceLevel(0.3)]).toEqual([
      'high',
      'medium',
      'low',
    ]);
  });

  it('çekim sorunu insan diliyle; başarılı/değişmemiş çekimde sorun yok', () => {
    expect(runProblem({ outcome: 'ok' })).toBeNull();
    expect(runProblem({ outcome: 'not_modified' })).toBeNull();
    expect(runProblem({ outcome: 'http_error', http_status: 404 })).toEqual({
      key: 'httpNotFound',
      status: 404,
    });
    expect(runProblem({ outcome: 'http_error', http_status: 503 })?.key).toBe('httpServer');
    expect(runProblem({ outcome: 'fetch_error', error_code: 'timeout' })?.key).toBe('timeout');
    expect(runProblem({ outcome: 'fetch_error', error_code: 'robots_unreachable' })?.key).toBe(
      'robotsUnreachable',
    );
    expect(runProblem({ outcome: 'ok', error_code: 'rejected:name' })?.key).toBe('rejectedEntries');
    expect(runProblem({ outcome: 'extract_error', error_code: 'extractor_off' })?.key).toBe(
      'extractorOff',
    );
    // BE-262: YouTube Data API koşu kodları kendi metinleriyle.
    expect(runProblem({ outcome: 'fetch_error', error_code: 'youtube_quota' })?.key).toBe(
      'youtubeQuota',
    );
    expect(runProblem({ outcome: 'fetch_error', error_code: 'youtube_rate_limited' })?.key).toBe(
      'youtubeRateLimited',
    );
    expect(runProblem({ outcome: 'fetch_error', error_code: 'youtube_key_refused' })?.key).toBe(
      'youtubeKeyRefused',
    );
    expect(runProblem({ outcome: 'robots_denied', error_code: 'youtube_api_off' })?.key).toBe(
      'youtubeApiOff',
    );
    expect(runProblem({ outcome: 'something_new' })?.key).toBe('unknown');
  });

  it('çekim filtreleri: başarısızların hepsi, bilinmeyen sonuç yok sayılır, "bugün" Türkiye gününün başı', () => {
    const outcomes = ['ok', 'unchanged', 'not_modified', 'http_error', 'blocked'];
    expect(outcomeQuery('basarisiz', outcomes)).toBe('http_error,blocked');
    expect(outcomeQuery('ok', outcomes)).toBe('ok');
    expect(outcomeQuery('nope', outcomes)).toBeUndefined();
    const now = new Date('2026-12-01T22:30:00Z'); // İstanbul'da 2 Aralık 01:30
    expect(runsFrom('bugun', now)).toBe('2026-12-01T21:00:00.000Z');
    expect(runsFrom('7-gun', now)).toBe('2026-11-24T22:30:00.000Z');
  });

  it('gezinme: etkinlik toplama grubu yalnız platform yöneticisinde; çekimler yolu ADMIN_PATHS’te', () => {
    const keys = (roles: string[]) =>
      adminNavGroups(roles)
        .groups.flatMap((g) => g.items)
        .map((i) => i.key);
    expect(keys(['platform_admin'])).toEqual(
      expect.arrayContaining(['ingestQueue', 'ingestSources', 'ingestRuns']),
    );
    expect(keys(['moderator', 'support', 'dpo'])).not.toContain('ingestQueue');
    expect(INGEST_RUNS_PATH).toBe('/admin/toplama/cekimler');
    // Eski kaynak ayrıntısı yan panele 308 (rota yok; `next.config.ts` `redirects()`).
    expect(MOVED_PATHS).toContainEqual({
      source: '/admin/toplama/kaynaklar/:kaynak([0-9a-fA-F-]{36})',
      destination: '/admin/toplama/kaynaklar?secili=:kaynak',
    });
    expect(sourcePanelHref(SRC, { durum: 'failing' })).toEqual({
      pathname: '/admin/toplama/kaynaklar',
      query: { durum: 'failing', secili: SRC },
    });
  });
});

// --- Şerit ---

const SUMMARY: IngestSummaryDTO = {
  pending_review: 9,
  last_run_at: '2026-12-02T08:48:00Z',
  sources: { total: 7, healthy: 5, silent: 0, failing: 1, paused: 1 },
  month: {
    start: '2026-11-30T21:00:00Z',
    spend_usd_micros: 12_400_000,
    cap_usd_micros: 50_000_000,
    calls: 1240,
  },
};

describe('maliyet ve tazelik şeridi', () => {
  const draw = async (summary: IngestSummaryDTO) =>
    renderWithProviders(
      (await resolveServerTree(
        <IngestStrip summary={summary} now={new Date('2026-12-02T09:00:00Z')} />,
      )) as ReactElement,
    );

  it('dört sayı, başka sayaç yok; tavanın altında uyarı yok', async () => {
    await draw(SUMMARY);
    const strip = screen.getByRole('region', { name: T.strip.label });
    const items = within(strip)
      .getAllByRole('listitem')
      .map((li) => norm(li.textContent ?? ''));
    expect(items).toEqual([
      'Bu ay $12,40 / $50',
      '1.240 çağrı',
      'Son tarama 12 dakika önce',
      'Onay bekleyen 9',
    ]);
    expect(strip.dataset.alert).toBeUndefined();
  });

  it('harcama tavanın %80’ini geçince uyarı rengi ve nedeni', async () => {
    await draw({ ...SUMMARY, month: { ...SUMMARY.month, spend_usd_micros: 41_000_000 } });
    const strip = screen.getByRole('region', { name: T.strip.label });
    expect(strip.dataset.alert).toBe('true');
    expect(within(strip).getByText(new RegExp(T.strip.nearCap))).toBeTruthy();
  });
});

// --- Onay kuyruğu ---

const EVENT: AdminImportedEventDTO = {
  id: EV1,
  kind: 'imported',
  label: 'Otomatik toplandı',
  ended: false,
  title: 'ArtLab atölyesi',
  starts_at: '2026-11-27T16:00:00Z',
  all_day: false,
  category: 'workshop',
  location_text: 'B-Blok',
  source_url: 'https://ornek.edu.tr/e/1',
  source_host: 'ornek.edu.tr',
  source_kind: 'web',
  source_handle: 'ornek.edu.tr',
  first_seen_at: '2026-11-20T09:00:00Z',
  source_id: SRC,
  university_id: UNI,
  status: 'pending_review',
  evidence: '27 Kasım ArtLab',
  evidence_missing: ['location_text'],
  review_reasons: ['low_confidence', 'club_unreviewed'],
  confidence: 0.62,
  expires_at: '2026-12-08T12:00:00Z',
  last_seen_at: '2026-11-12T08:00:00Z',
  created_at: '2026-11-11T08:00:00Z',
};
const EVENT2: AdminImportedEventDTO = {
  ...EVENT,
  id: EV2,
  title: 'Kariyer Günü',
  review_reasons: ['sensitive_club'],
  evidence_missing: [],
};

describe('onay kuyruğu', () => {
  const drawQueue = (
    status: 'pending_review' | 'imported' | 'hidden' = 'pending_review',
    events = [EVENT, EVENT2],
  ) =>
    renderWithProviders(
      <>
        <ReviewQueue status={status} first={{ items: events.map((e) => ({ ...e, status })) }} />
        <Toaster />
      </>,
    );

  it('J ile ilk kayıt açılır: güven, nedenler insan diliyle, kanıtta olmayan alan, kaynak', async () => {
    drawQueue();
    fireEvent.keyDown(document.body, { key: 'j' });
    const panel = await screen.findByRole('region', { name: 'ArtLab atölyesi' });
    expect(within(panel).getByText('0,62 (orta)')).toBeTruthy();
    expect(within(panel).getByText(Q.reviewReasons.low_confidence)).toBeTruthy();
    expect(within(panel).getByText(Q.reviewReasons.club_unreviewed)).toBeTruthy();
    expect(within(panel).getByText('Kaynaktaki metinde yok: yer')).toBeTruthy();
    expect(within(panel).getByText('27 Kasım ArtLab')).toBeTruthy();
    expect(
      within(panel)
        .getByRole('link', { name: new RegExp(Q.source) })
        .getAttribute('href'),
    ).toBe('https://ornek.edu.tr/e/1');
    expect(window.location.search).toContain(`secili=${EV1}`);
  });

  it('A onaylar: kayıt düşer, sıradaki açılır, istek 5 sn sonra gider; Geri al gönderimi iptal eder', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const approved: string[] = [];
    server.use(
      http.post('*/api/v1/admin/ingest/imported-events/:id/approve', ({ params, request }) => {
        expect(request.headers.get('idempotency-key')).toBeTruthy();
        approved.push(String(params.id));
        return HttpResponse.json({ ...EVENT, status: 'imported' });
      }),
    );
    drawQueue();
    fireEvent.keyDown(document.body, { key: 'j' });
    await screen.findByRole('region', { name: 'ArtLab atölyesi' });
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(await screen.findByRole('region', { name: 'Kariyer Günü' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /ArtLab/ })).toBeNull();
    expect(await screen.findByText('Onaylandı: ArtLab atölyesi')).toBeTruthy();
    expect(approved).toEqual([]);
    // Geri al: kayıt listeye döner, istek gitmez.
    fireEvent.click(screen.getByRole('button', { name: Q.done.undo }));
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS + 100);
    });
    expect(approved).toEqual([]);
    expect(screen.getByRole('region', { name: 'ArtLab atölyesi' })).toBeTruthy();
    // Yeniden onay: süre dolunca gider.
    fireEvent.keyDown(document.body, { key: 'a' });
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS + 100);
    });
    await vi.waitFor(() => expect(approved).toEqual([EV1]));
  });

  it('R hazır gerekçe menüsünü açar, Enter ilk gerekçeyle reddeder; S atlar; girdi odaktayken kısayol yok', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const rejected: unknown[] = [];
    server.use(
      http.post('*/api/v1/admin/ingest/imported-events/:id/reject', async ({ request, params }) => {
        rejected.push({ id: params.id, body: await request.json() });
        return HttpResponse.json({ ...EVENT, status: 'rejected', reject_reason: 'not_an_event' });
      }),
    );
    drawQueue();
    fireEvent.keyDown(document.body, { key: 'j' });
    await screen.findByRole('region', { name: 'ArtLab atölyesi' });
    fireEvent.keyDown(document.body, { key: 's' });
    expect(await screen.findByRole('region', { name: 'Kariyer Günü' })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'k' });
    await screen.findByRole('region', { name: 'ArtLab atölyesi' });
    fireEvent.keyDown(document.body, { key: 'r' });
    const menu = await screen.findByRole('menu');
    const first = within(menu).getByRole('menuitem', { name: Q.rejectReasons.not_an_event });
    await vi.waitFor(() => expect(document.activeElement).toBe(first));
    fireEvent.keyDown(first, { key: 'Enter' });
    expect(await screen.findByText('Reddedildi: ArtLab atölyesi')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(UNDO_MS + 100);
    });
    await vi.waitFor(() =>
      expect(rejected).toEqual([{ id: EV1, body: { reason: 'not_an_event' } }]),
    );
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { key: 'j' });
    expect(screen.getByRole('region', { name: 'Kariyer Günü' })).toBeTruthy();
    input.remove();
  });

  it('yayındaki kayıtta Gizle (H) var, Onayla/Reddet yok; boş sekmede tek satır', async () => {
    drawQueue('imported', [EVENT]);
    fireEvent.keyDown(document.body, { key: 'j' });
    const panel = await screen.findByRole('region', { name: 'ArtLab atölyesi' });
    expect(within(panel).getByRole('button', { name: /Gizle/ })).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: /Onayla/ })).toBeNull();
    expect(within(panel).queryByRole('button', { name: /Reddet/ })).toBeNull();
  });

  it('kaynaktaki değişiklik (BE-250): bekleyende neyin denetleneceği, gizlide kaynağın geri getirebileceği', async () => {
    const changed: AdminImportedEventDTO = { ...EVENT, review_reasons: ['source_changed'] };
    const { unmount } = drawQueue('pending_review', [changed]);
    fireEvent.keyDown(document.body, { key: 'j' });
    expect(await screen.findByText(Q.reviewReasons.source_changed)).toBeTruthy();
    expect(screen.getByText(Q.sourceChangedNote)).toBeTruthy();
    unmount();
    drawQueue('hidden', [{ ...changed, hidden_reason: 'source_withdrawn' }]);
    fireEvent.keyDown(document.body, { key: 'j' });
    expect(
      await screen.findByText(
        `Gizlenme nedeni: ${T.hiddenReasons.source_withdrawn} ${Q.sourceWithdrawnNote}`,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(Q.sourceChangedNote)).toBeNull();
  });

  it.each([
    ['pending_review', 'approve'],
    ['hidden', 'status'],
  ] as const)(
    'hesabı çıkmış kaydın %s hâlinden yayımı 422: neden kayıt dilinde, kayıt listeye döner',
    async (status, path) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      server.use(
        problem('post', `/api/v1/admin/ingest/imported-events/:id/${path}`, {
          status: 422,
          code: 'ingest.account_opted_out',
        }),
      );
      drawQueue(status, [EVENT]);
      fireEvent.keyDown(document.body, { key: 'j' });
      await screen.findByRole('region', { name: 'ArtLab atölyesi' });
      fireEvent.keyDown(document.body, { key: 'a' });
      await act(async () => {
        vi.advanceTimersByTime(UNDO_MS + 100);
      });
      expect(await screen.findByText(Q.optedOut)).toBeTruthy();
      expect(await screen.findByRole('link', { name: /ArtLab/ })).toBeTruthy();
    },
  );

  it.each([undefined, 3])(
    'kaynak sayısı %s ise boş kuyruk için kaynak eksikliği varsayılmaz',
    (sourceCount) => {
      renderWithProviders(
        <ReviewQueue status="pending_review" sourceCount={sourceCount} first={{ items: [] }} />,
      );
      expect(screen.getByText(Q.empty)).toBeTruthy();
      expect(screen.queryByText(Q.noSources)).toBeNull();
    },
  );

  it('hiç kaynak yoksa ilk kaynağı eklemek için Kaynaklar sayfasına yönlendirir', () => {
    renderWithProviders(
      <ReviewQueue status="pending_review" sourceCount={0} first={{ items: [] }} />,
    );
    expect(screen.getByText(Q.noSources)).toBeTruthy();
    expect(screen.getByRole('link', { name: Q.seeSources }).getAttribute('href')).toBe(
      '/admin/toplama/kaynaklar',
    );
  });

  it('kaynak filtresi varken kuyruğun tamamı boşmuş gibi göstermez', () => {
    renderWithProviders(
      <ReviewQueue status="pending_review" sourceId={SRC} sourceCount={0} first={{ items: [] }} />,
    );
    expect(screen.getByText(Q.emptySource)).toBeTruthy();
    expect(screen.queryByText(Q.noSources)).toBeNull();
  });
});

// --- Kaynaklar ---

const RUN: IngestRunDTO = {
  id: 'r1',
  started_at: '2026-11-12T08:00:00Z',
  finished_at: '2026-11-12T08:00:05Z',
  outcome: 'http_error',
  http_status: 503,
  error_code: undefined,
  bytes: 0,
  found: 0,
  created: 0,
  updated: 0,
  rejected: 0,
  input_tokens: 0,
  output_tokens: 0,
};

const SOURCE: IngestSourceDetailDTO = {
  id: SRC,
  kind: 'events',
  adapter: 'htmlpage',
  url: 'https://kulup.ornek.edu.tr/etkinlikler',
  host: 'kulup.ornek.edu.tr',
  label: 'Robotik kulübü etkinlikleri',
  university_id: UNI,
  interval_hours: 6,
  enabled: false,
  club_verified: false,
  health: 'paused',
  month_calls: 0,
  paused_reason: 'failures',
  fail_count: 5,
  zero_yield_runs: 0,
  last_error: 'http_error',
  created_at: '2026-11-11T09:00:00Z',
  updated_at: '2026-11-12T09:00:00Z',
  runs: [RUN],
};

function KindLabel({ kind }: { kind: string }) {
  return <span>{useKindLabel()(kind)}</span>;
}

describe('kaynaklar', () => {
  it('4 durumlu çip; bilinmeyen durum ve tür kırmaz (genel rozet)', () => {
    renderWithProviders(
      <>
        <HealthBadge health="failing" />
        <HealthBadge health="rate_limited" />
        <KindLabel kind="club_list" />
        <KindLabel kind="instagram" />
      </>,
    );
    expect(screen.getByText(T.health.failing)).toBeTruthy();
    expect(screen.getByText('rate_limited')).toBeTruthy();
    expect(screen.getByText(T.kinds.club_list)).toBeTruthy();
    expect(screen.getByText(T.kindUnknown)).toBeTruthy();
  });

  it('son sorun insan diliyle; ham kod yalnız katlanır ayrıntıda', () => {
    renderWithProviders(
      <LastProblem run={{ ...RUN, error_code: 'timeout', outcome: 'fetch_error' }} />,
    );
    expect(screen.getByText(/Site zamanında yanıt vermedi/)).toBeTruthy();
    const details = screen.getByText(T.detail.details).closest('details')!;
    expect(details.open).toBe(false);
    expect(within(details).getByText('timeout').tagName).toBe('CODE');
  });

  it('ayarlar: aç + sıklık gönderilir, Idempotency-Key; sonra sayfa yenilenir', async () => {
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
});

// --- Çekimler ---

const RUN_ROW: AdminIngestRunDTO = {
  ...RUN,
  id: 'run-1',
  outcome: 'parse_error',
  http_status: 200,
  error_code: 'parse',
  source: {
    id: SRC,
    label: 'ODTÜ etkinlikleri',
    host: 'odtu.edu.tr',
    kind: 'events',
    university_id: UNI,
  },
};

describe('taramalar', () => {
  it('gün başlığı, başarısız tarama insan diliyle, ayrıntı yerinde katlı', () => {
    renderWithProviders(
      <RunLog
        params={{}}
        first={{
          items: [
            RUN_ROW,
            {
              ...RUN_ROW,
              id: 'run-2',
              outcome: 'ok',
              http_status: 200,
              error_code: undefined,
              found: 14,
              created: 0,
              rejected: 6,
            },
          ],
        }}
        empty="—"
      />,
    );
    expect(screen.getByRole('heading', { name: /12 Kasım 2026/ })).toBeTruthy();
    expect(screen.getAllByText(T.problems.parse).length).toBeGreaterThan(0);
    expect(screen.getByText('14 bulundu · 0 yeni · 6 reddedildi')).toBeTruthy();
    const code = screen.getByText('parse');
    expect(code.closest('details')?.open).toBe(false);
  });
});

// --- Kulüpler sekmesi ---

const CLUB_ROW: ImportedClubDTO = {
  club_id: CLUB,
  name: 'Dans Topluluğu',
  slug: 'dans',
  university_id: UNI,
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
