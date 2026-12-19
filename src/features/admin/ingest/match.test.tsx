// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type {
  BulkSocialResultDTO,
  IngestSourceDetailDTO,
  IngestSourceDTO,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { AdminPage } from '../components/admin-page';
import { MatchList } from './components/match-list';
import { SocialImportAction, SocialImportForm } from './components/social-import-form';
import { CreateSourceForm } from './components/source-forms';
import { SourcePanel } from './components/source-panel';
import { SourceTable } from './components/source-table';
import { isYouTubeHandle, matchDecisions, matchEffects, matchQuery, runProblem } from './list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
const { navigationMock } = await import('@/test/navigation-mock');

const T = tr.admin.ingest;
const M = T.matches;
const I = T.import;
const C = T.sources.create;
const CLUB = '0190a000-0000-7000-8000-0000000147c1';
const CLUB2 = '0190a000-0000-7000-8000-0000000147c2';
const UNI = '0190a000-0000-7000-8000-0000000147b1';

afterEach(() => {
  vi.clearAllMocks();
});

const WAITING: IngestSourceDTO = {
  id: '0190a000-0000-7000-8000-0000000147a1',
  kind: 'social',
  adapter: 'instagram_public',
  url: 'https://www.instagram.com/ornek.robotik/',
  host: 'www.instagram.com',
  handle: 'ornek.robotik',
  label: 'Instagram @ornek.robotik',
  university_id: UNI,
  club_id: CLUB,
  club_name: 'Örnek Robotik Kulübü',
  club_verified: false,
  found_via: 'club_site',
  club_match_score: 80,
  interval_hours: 24,
  enabled: false,
  health: 'paused',
  month_calls: 0,
  paused_reason: 'match_review',
  fail_count: 0,
  zero_yield_runs: 0,
  created_at: '2026-12-18T09:00:00Z',
  updated_at: '2026-12-18T09:00:00Z',
};
const READING: IngestSourceDTO = {
  ...WAITING,
  id: '0190a000-0000-7000-8000-0000000147a2',
  url: 'https://www.instagram.com/ornek_topluluk/',
  label: 'Instagram @ornek_topluluk',
  found_via: 'import',
  club_match_score: 0,
  enabled: true,
  health: 'healthy',
  paused_reason: undefined,
};
const VERIFIED: IngestSourceDTO = { ...READING, club_verified: true };

/** Ayar ucu: gövdeleri toplar, `reply` ile değişmiş kaynağı döndürür. */
function settingsServer(source: IngestSourceDTO, reply: Partial<IngestSourceDetailDTO>) {
  const seen: { body: unknown; key: string | null }[] = [];
  server.use(
    http.post(`*/api/v1/admin/ingest/sources/${source.id}/settings`, async ({ request }) => {
      seen.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
      return HttpResponse.json({ ...source, runs: [], ...reply });
    }),
  );
  return seen;
}

const drawList = (items: IngestSourceDTO[], next_cursor?: string) => {
  renderWithProviders(
    <MatchList
      params={matchQuery(false)}
      first={{ items, next_cursor }}
      universities={{ [UNI]: 'Örnek Üniversitesi' }}
      empty={M.empty}
    />,
  );
  return userEvent.setup();
};
const openName = (decision: keyof typeof M.decisions, source: IngestSourceDTO) =>
  `${M.decisions[decision].open}: ${source.label}`;

describe('eşleme kuralları', () => {
  it('karar kaynağın durumundan: reddedilip duranda yalnız onay, çıkmış hesapta karar yok', () => {
    expect(matchDecisions(WAITING)).toEqual(['confirm', 'reject']);
    expect(matchDecisions(READING)).toEqual(['confirm', 'reject']);
    const stopped: IngestSourceDTO = { ...WAITING, paused_reason: 'admin' };
    expect(matchDecisions(stopped)).toEqual(['confirm', 'reject']);
    expect(matchDecisions({ ...stopped, club_match_refused: true })).toEqual(['confirm']);
    expect(matchDecisions({ ...READING, club_match_refused: true })).toEqual(['confirm', 'reject']);
    expect(matchDecisions(VERIFIED)).toEqual(['withdraw']);
    expect(matchDecisions({ ...WAITING, paused_reason: 'optout' })).toEqual([]);
    expect(matchDecisions({ ...READING, club_id: undefined })).toEqual([]);
  });

  it('pencerenin söylediği, Go’nun o durumda yapacağı (BE-270)', () => {
    expect(matchEffects(WAITING, 'confirm')).toEqual(['starts', 'claimed']);
    expect(matchEffects(READING, 'confirm')).toEqual(['publishes']);
    const paused = (paused_reason: IngestSourceDTO['paused_reason']) =>
      matchEffects({ ...WAITING, paused_reason }, 'confirm');
    expect(paused('admin')).toEqual(['publishes', 'staysPaused']);
    expect(paused('claimed')).toEqual(['staysPaused']);
    expect(paused('content_mismatch')).toEqual(['staysPaused']);
    expect(matchEffects(WAITING, 'reject')).toEqual(['stops', 'final']);
    expect(matchEffects(READING, 'reject')).toEqual(['stops', 'keepsWaiting', 'final']);
    expect(matchEffects(VERIFIED, 'withdraw')).toEqual(['unpublishes', 'keepsReading', 'final']);
    expect(matchEffects({ ...VERIFIED, enabled: false }, 'withdraw')).toEqual([
      'unpublishes',
      'final',
    ]);
  });
});

describe('BE-273 alanları', () => {
  it('kuyruk reddedilenleri almaz; reddedilenler ayrı süzgeç', () => {
    expect(matchQuery(false)).toEqual({ club_verified: 'false', club_match_refused: 'false' });
    expect(matchQuery(true)).toEqual({ club_match_refused: 'true' });
  });

  it('alt kaynağı olabilen kaynakta karar onları da bağlar; hesapta ve Linktree’de söylenmez', () => {
    const page: IngestSourceDTO = { ...READING, kind: 'events', adapter: 'sitemap' };
    for (const decision of ['confirm', 'reject', 'withdraw'] as const) {
      expect(matchEffects(page, decision)).toContain('children');
      expect(matchEffects(READING, decision)).not.toContain('children');
      expect(matchEffects({ ...page, adapter: 'linktree' }, decision)).not.toContain('children');
    }
  });

  it('kapalı Linktree okuması: çekim sorunu ve duraklatma nedeni robots.txt demez', () => {
    expect(runProblem({ outcome: 'robots_denied', error_code: 'linktree_off' })).toEqual({
      key: 'linktreeOff',
    });
    drawList([
      { ...READING, enabled: false, kind: 'events', adapter: 'linktree', paused_reason: 'robots' },
    ]);
    expect(screen.getByText(`Duraklatıldı: ${T.pausedReasons.linktree_off}`)).toBeTruthy();
  });
});

describe('eşleme kuyruğu', () => {
  it('başlıktaki CSV eylemi yan paneli açar, kapanınca aynı satır ve odak korunur', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <AdminPage
        wide
        title={T.sources.title}
        actions={<SocialImportAction universities={[{ value: UNI, label: 'Örnek' }]} />}
      >
        <MatchList
          params={matchQuery(false)}
          first={{ items: [WAITING] }}
          universities={{ [UNI]: 'Örnek' }}
          empty={M.empty}
        />
      </AdminPage>,
    );
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('heading', { level: 1, name: T.sources.title })).toBeTruthy();
    const row = main.getByRole('rowheader');
    const trigger = main.getByRole('button', { name: I.title });
    await user.click(trigger);
    const sheet = await screen.findByRole('dialog', { name: I.title });
    expect(within(sheet).getByLabelText(I.file)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(main.getByRole('rowheader')).toBe(row);
  });

  it('satır: kulüp, hesap bağlantısı, nereden, puan, durum', () => {
    drawList([WAITING, { ...READING, club_id: CLUB2, club_name: undefined }]);
    const rows = screen.getAllByRole('rowheader').map((cell) => cell.closest('tr')!);
    const first = within(rows[0]!);
    expect(first.getByRole('link', { name: 'Örnek Robotik Kulübü' }).getAttribute('href')).toBe(
      ADMIN_PATHS.org(CLUB),
    );
    expect(first.getByText('Örnek Üniversitesi')).toBeTruthy();
    const account = first.getByRole('link', { name: /@ornek\.robotik/ });
    expect(account.getAttribute('href')).toBe(WAITING.url);
    expect(account.getAttribute('rel')).toContain('noopener');
    expect(first.getByText(M.foundVia.club_site)).toBeTruthy();
    expect(first.getByText('80')).toBeTruthy();
    expect(first.getByText(M.waiting)).toBeTruthy();
    const second = within(rows[1]!);
    expect(second.getByRole('link', { name: M.clubUnknown })).toBeTruthy();
    expect(second.getByText('0')).toBeTruthy();
    expect(second.getByText(M.reading)).toBeTruthy();
  });

  it('vazgeçince istek yok, odak düğmeye döner', async () => {
    const seen = settingsServer(WAITING, {});
    const user = drawList([WAITING]);
    await user.click(screen.getByRole('button', { name: openName('confirm', WAITING) }));
    const dialog = await screen.findByRole('alertdialog', { name: M.decisions.confirm.title });
    expect(within(dialog).getByText(`${WAITING.label} · Örnek Robotik Kulübü`)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: M.cancel }));
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: openName('confirm', WAITING) }),
      ),
    );
    expect(seen).toEqual([]);
  });

  it('onay club_verified gönderir; sonuç Go’nun döndürdüğü durumdan, odak sonuçta', async () => {
    const seen = settingsServer(WAITING, {
      club_verified: true,
      enabled: true,
      paused_reason: undefined,
    });
    const user = drawList([WAITING]);
    await user.click(screen.getByRole('button', { name: openName('confirm', WAITING) }));
    await user.click(await screen.findByRole('button', { name: M.decisions.confirm.submit }));
    const panel = await screen.findByRole('status', { name: M.decisions.confirm.done });
    expect(within(panel).getByText(`${M.reading}. ${M.effects.publishes}`)).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(panel).getByText(M.decisions.confirm.done)),
    );
    expect(seen).toEqual([{ body: { club_verified: true }, key: expect.any(String) }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('kulüp sahiplenilmişse hesap duraklatılmış kalır, sonuç yayımdan söz etmez', async () => {
    settingsServer(WAITING, { club_verified: true, paused_reason: 'claimed' });
    const user = drawList([WAITING]);
    await user.click(screen.getByRole('button', { name: openName('confirm', WAITING) }));
    await user.click(await screen.findByRole('button', { name: M.decisions.confirm.submit }));
    const panel = await screen.findByRole('status', { name: M.decisions.confirm.done });
    expect(within(panel).getByText(`Duraklatıldı: ${T.pausedReasons.claimed}.`)).toBeTruthy();
    expect(within(panel).queryByText(M.effects.publishes, { exact: false })).toBeNull();
  });

  it('yanlış eşleme hesabı da durdurur', async () => {
    const seen = settingsServer(READING, { enabled: false, paused_reason: 'admin' });
    const user = drawList([READING]);
    await user.click(screen.getByRole('button', { name: openName('reject', READING) }));
    await user.click(await screen.findByRole('button', { name: M.decisions.reject.submit }));
    const panel = await screen.findByRole('status', { name: M.decisions.reject.done });
    expect(within(panel).getByText(M.effects.final)).toBeTruthy();
    expect(seen[0]!.body).toEqual({ club_verified: false, enabled: false });
  });

  it('hata pencerede görünür, pencere açık kalır', async () => {
    server.use(
      problem('post', `/api/v1/admin/ingest/sources/${WAITING.id}/settings`, {
        status: 404,
        code: 'ingest.not_found',
      }),
    );
    const user = drawList([WAITING]);
    await user.click(screen.getByRole('button', { name: openName('confirm', WAITING) }));
    await user.click(await screen.findByRole('button', { name: M.decisions.confirm.submit }));
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('status', { name: M.decisions.confirm.done })).toBeNull();
  });

  it('devam sayfasının süzgeci aynı, kulüp adı kaynakla gelir', async () => {
    const urls: string[] = [];
    server.use(
      http.get('*/api/v1/admin/ingest/sources', ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({
          items: [{ ...READING, club_id: CLUB2, club_name: 'Örnek Satranç Kulübü' }],
        });
      }),
    );
    const user = drawList([WAITING], 'imlec');
    await user.click(screen.getByRole('button', { name: tr.forms.loadMore }));
    expect(await screen.findByRole('link', { name: 'Örnek Satranç Kulübü' })).toBeTruthy();
    expect(new URL(urls[0]!).searchParams.get('club_verified')).toBe('false');
    expect(new URL(urls[0]!).searchParams.get('club_match_refused')).toBe('false');
    expect(new URL(urls[0]!).searchParams.get('cursor')).toBe('imlec');
  });
});

describe('kaynak listesi ve yan panel', () => {
  it('eşleme bekleyen kaynak: kendi çipi, Sürdür yok; Linktree kendi adıyla', async () => {
    const user = userEvent.setup();
    const linktree: IngestSourceDTO = {
      ...READING,
      kind: 'events',
      adapter: 'linktree',
      label: 'Linktree ornek',
      host: 'linktr.ee',
    };
    renderWithProviders(
      <SourceTable
        params={{}}
        first={{ items: [WAITING, linktree] }}
        universities={{}}
        now="2026-12-18T09:00:00Z"
        empty="—"
        query={{}}
      />,
    );
    expect(screen.getByText(T.sources.matchPending)).toBeTruthy();
    expect(screen.getByText(`linktr.ee · ${T.kinds.linktree}`)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /@ornek\.robotik/ }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([T.sources.view]);
  });

  const drawPanel = (source: IngestSourceDTO) =>
    renderWithProviders(
      <SourcePanel
        source={{ ...source, runs: [] }}
        closeHref={{ pathname: ADMIN_PATHS.ingestSources, query: {} }}
      />,
    );

  it('onay bekleyende ayar formu yok, Onayla var', async () => {
    drawPanel(WAITING);
    expect(await screen.findByRole('button', { name: openName('confirm', WAITING) })).toBeTruthy();
    expect(screen.getByText(M.unverified)).toBeTruthy();
    expect(screen.getByText(`Duraklatıldı: ${T.pausedReasons.match_review}`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: T.detail.settings.submit })).toBeNull();
  });

  it('onaylı eşleme geri alınır: yalnız club_verified=false, etkinlikler kuyruğa döner', async () => {
    const seen = settingsServer(VERIFIED, { club_verified: false });
    const user = userEvent.setup();
    drawPanel(VERIFIED);
    await user.click(await screen.findByRole('button', { name: openName('withdraw', VERIFIED) }));
    const dialog = await screen.findByRole('alertdialog', { name: M.decisions.withdraw.title });
    expect(within(dialog).getByText(M.effects.unpublishes)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: M.decisions.withdraw.submit }));
    expect(await screen.findByRole('status', { name: M.decisions.withdraw.done })).toBeTruthy();
    expect(seen[0]!.body).toEqual({ club_verified: false });
  });
});

describe('CSV içe aktarma', () => {
  const CSV = 'kulup_adi,instagram\nÖrnek Robotik Kulübü,ornek.robotik\n';
  const send = async (content: BlobPart) => {
    const user = userEvent.setup();
    renderWithProviders(<SocialImportForm universities={[{ value: UNI, label: 'Örnek' }]} />);
    await user.selectOptions(screen.getByRole('combobox', { name: I.university }), UNI);
    await user.upload(
      screen.getByLabelText(I.file),
      new File([content], 'kulupler.csv', { type: 'text/csv' }),
    );
    await user.click(screen.getByRole('button', { name: I.submit }));
  };

  it('dosyanın metni ve üniversite gider; atlananlar satır, sütun ve nedeniyle', async () => {
    const bodies: unknown[] = [];
    const reply: BulkSocialResultDTO = {
      created: 2,
      existing: 1,
      skipped: 1,
      rows: [
        { index: 0, line: 2, column: 'instagram', status: 'created', club_verified: false },
        {
          index: 1,
          line: 5,
          column: 'x_twitter',
          handle: 'ornek',
          status: 'skipped',
          reason: 'club_ambiguous',
          club_verified: false,
        },
      ],
    };
    server.use(
      http.post('*/api/v1/admin/ingest/social-sources/import', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(reply);
      }),
    );
    await send(CSV);
    const panel = await screen.findByRole('status', { name: '2 hesap eklendi' });
    expect(within(panel).getByText('1 hesap zaten vardı, 1 hesap atlandı.')).toBeTruthy();
    expect(
      within(panel)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([`Satır 5 · x_twitter · ornek: ${I.reasons.club_ambiguous}`]);
    expect(bodies).toEqual([{ university_id: UNI, csv: CSV }]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('Go dosyayı okuyamazsa ileti dosya alanında', async () => {
    server.use(
      http.post('*/api/v1/admin/ingest/social-sources/import', () =>
        HttpResponse.json(
          {
            type: 'urn:koro:problem:validation_failed',
            title: 'Validation failed',
            status: 422,
            code: 'validation_failed',
            errors: [{ location: 'body.csv', message: 'names no account' }],
          },
          { status: 422, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    await send(CSV);
    await waitFor(() =>
      expect(screen.getByLabelText(I.file).getAttribute('aria-invalid')).toBe('true'),
    );
    expect(screen.getAllByText(I.invalid, { exact: false }).length).toBeGreaterThan(0);
  });

  it('UTF-8 olmayan dosya gönderilmez', async () => {
    const post = vi.fn(() => HttpResponse.json({}));
    server.use(http.post('*/api/v1/admin/ingest/social-sources/import', post));
    // Windows-1254 "ü" (0xFC): UTF-8 olarak okunamaz.
    await send(new Uint8Array([0x6b, 0xfc, 0x6c, 0xfc, 0x70]));
    expect((await screen.findAllByText(I.encoding)).length).toBeGreaterThan(0);
    expect(post).not.toHaveBeenCalled();
  });
});

describe('kaynak ekleme: YouTube kanalı (BE-270)', () => {
  it('@ad adresi tanınır; kanal sayfası ve başka site değil', () => {
    expect(isYouTubeHandle('https://www.youtube.com/@ornekkulup')).toBe(true);
    expect(isYouTubeHandle('https://youtube.com/@ornekkulup/videos')).toBe(true);
    expect(isYouTubeHandle('https://www.youtube.com/channel/UCornek')).toBe(false);
    expect(isYouTubeHandle('https://ornek.com/@ornekkulup')).toBe(false);
    expect(isYouTubeHandle('@ornekkulup')).toBe(false);
  });

  const submit = async (
    reply: { status: number; code: string; retryAfter?: string },
    url = 'https://www.youtube.com/@ornekkulup',
  ) => {
    server.use(
      http.post('*/api/v1/admin/ingest/sources', () =>
        HttpResponse.json(
          {
            type: `urn:koro:problem:${reply.code}`,
            title: 'x',
            status: reply.status,
            code: reply.code,
            errors: [{ location: 'body.url', message: 'x' }],
          },
          {
            status: reply.status,
            headers: {
              'content-type': 'application/problem+json',
              ...(reply.retryAfter ? { 'Retry-After': reply.retryAfter } : {}),
            },
          },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<CreateSourceForm universities={[{ value: UNI, label: 'Örnek' }]} />);
    expect(screen.getByText(C.urlHint)).toBeTruthy();
    await user.selectOptions(screen.getByRole('combobox', { name: C.kind }), 'events');
    await user.selectOptions(screen.getByRole('combobox', { name: C.adapter }), 'rss');
    await user.type(screen.getByRole('textbox', { name: C.url }), url);
    await user.type(screen.getByRole('textbox', { name: C.label }), 'Örnek kanal');
    await user.selectOptions(screen.getByRole('combobox', { name: C.university }), UNI);
    await user.click(screen.getByRole('button', { name: C.submit }));
  };

  it('422: ne girileceğini söyler; başka adreste genel ileti', async () => {
    await submit({ status: 422, code: 'ingest.url_not_allowed' });
    expect(await screen.findByText(C.youtube.handle)).toBeTruthy();
  });

  it('başka adresin 422’si genel iletiyle adres alanında', async () => {
    await submit({ status: 422, code: 'ingest.url_not_allowed' }, 'https://ornek.com/etkinlik');
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: C.url }).getAttribute('aria-invalid')).toBe(
        'true',
      ),
    );
    expect(screen.queryByText(C.youtube.handle)).toBeNull();
  });

  it('503 + Retry-After: kota iletisi ve yenilenme zamanı; form kilitlenmez', async () => {
    await submit({ status: 503, code: 'unavailable', retryAfter: '7200' });
    expect(await screen.findByText(C.youtube.quota)).toBeTruthy();
    expect(screen.getByText(/^YouTube kotası .+ yenilenir\.$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: C.submit }).getAttribute('aria-disabled')).not.toBe(
      'true',
    );
  });

  it('503 başlıksız: YouTube yanıt vermiyor', async () => {
    await submit({ status: 503, code: 'unavailable' });
    expect(await screen.findByText(C.youtube.busy)).toBeTruthy();
  });
});
