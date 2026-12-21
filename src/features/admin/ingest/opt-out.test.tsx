// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AdminImportedEventDTOHiddenReason,
  AdminImportedEventDTOReviewReasonsItem,
  AdminListSocialOptOutsPlatform,
  AdminWithdrawOptOutInputBodyReason,
  BulkSocialRowDTOReason,
  IngestRunDTOOutcome,
  IngestRunSourceDTOKind,
  type IngestSourceDetailDTO,
  type IngestSourceDTO,
  IngestSourceDTOFoundVia,
  IngestSourceDTOKind,
  IngestSourceDTOPausedReason,
  type SocialOptOutDTO,
  type SocialOptOutItemDTO,
  type SocialOptOutWithdrawalDTO,
} from '@/lib/api/generated/model';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { OptOutList } from './components/opt-out-list';
import { SourceHeaderActions } from './components/source-header-actions';
import { SourcePanel } from './components/source-panel';
import { SourceTable } from './components/source-table';
import { OPT_OUT_PLATFORMS } from './list';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
const { navigationMock } = await import('@/test/navigation-mock');

const T = tr.admin.ingest;
const O = T.optOut;
const URL_PATH = '*/api/v1/admin/ingest/social-optouts';

afterEach(() => {
  vi.clearAllMocks();
});

type Seen = { body: unknown; key: string | null; url: string };

/** Ucu taklit eder: istekleri toplar, `reply` yanıtını verir. */
function optOutServer(reply: Partial<SocialOptOutDTO> = {}) {
  const seen: Seen[] = [];
  server.use(
    http.post(URL_PATH, async ({ request }) => {
      seen.push({
        body: await request.json(),
        key: request.headers.get('idempotency-key'),
        url: request.url,
      });
      return HttpResponse.json({
        platform: 'instagram',
        handle: 'robotik',
        created: true,
        sources_paused: 1,
        events_hidden: 4,
        ...reply,
      });
    }),
  );
  return seen;
}

/** Kaynaklar başlığının `⋯` menüsünden formu açar. */
async function openForm() {
  const user = userEvent.setup();
  renderWithProviders(<SourceHeaderActions universities={[]} />);
  await user.click(screen.getByRole('button', { name: tr.ui.moreActions }));
  await user.click(await screen.findByRole('menuitem', { name: O.title }));
  await screen.findByRole('dialog', { name: O.title });
  return user;
}

describe('hesabı okumayı durdur', () => {
  it('alan adı ve ipucu platforma göre; platformlar sözleşmeden', async () => {
    const user = await openForm();
    const platform = screen.getByRole('combobox', { name: O.platform });
    expect(within(platform).getAllByRole('option')).toHaveLength(OPT_OUT_PLATFORMS.length + 1);
    expect(screen.getByRole('textbox', { name: O.handle.none })).toBeTruthy();
    for (const value of ['instagram', 'luma', 'youtube', 'meetup'] as const) {
      await user.selectOptions(platform, value);
      const field = screen.getByRole('textbox', { name: O.handle[value] });
      expect(field.getAttribute('aria-describedby')).toBeTruthy();
      expect(screen.getByText(O.hints[value])).toBeTruthy();
    }
  });

  it('onaydan önce istek yok; vazgeçince yazılan kalır ve odak alana döner', async () => {
    const seen = optOutServer();
    const user = await openForm();
    await user.selectOptions(screen.getByRole('combobox', { name: O.platform }), 'instagram');
    await user.type(screen.getByRole('textbox', { name: O.handle.instagram }), '@Robotik');
    await user.click(screen.getByRole('button', { name: O.submit }));
    const dialog = await screen.findByRole('alertdialog', {
      name: '“@Robotik” artık okunmasın mı?',
    });
    expect(within(dialog).getByText(/bir yönetici yeniden izin verene kadar okunmaz/)).toBeTruthy();
    for (const line of [O.dialog.sources, O.dialog.events, O.dialog.promoted, O.dialog.kept]) {
      expect(within(dialog).getByText(line)).toBeTruthy();
    }
    await user.click(within(dialog).getByRole('button', { name: O.dialog.cancel }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: O.handle.instagram });
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(field.value).toBe('@Robotik');
    expect(seen).toEqual([]);
  });

  it('onaylanınca gövdeyle gider, sonuç sayıları gösterir, form boşalır, ad adrese yazılmaz', async () => {
    const seen = optOutServer();
    const user = await openForm();
    await user.selectOptions(screen.getByRole('combobox', { name: O.platform }), 'instagram');
    await user.type(screen.getByRole('textbox', { name: O.handle.instagram }), '@Robotik');
    await user.click(screen.getByRole('button', { name: O.submit }));
    await user.click(await screen.findByRole('button', { name: O.dialog.confirm }));
    const panel = await screen.findByRole('status', { name: O.result.created });
    expect(within(panel).getByText('Instagram · robotik')).toBeTruthy();
    expect(within(panel).getByText('1 kaynak durdu, 4 kayıt gizlendi.')).toBeTruthy();
    expect(within(panel).getByText(O.result.cache)).toBeTruthy();
    expect(within(panel).queryByText(O.result.noSource)).toBeNull();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      body: { platform: 'instagram', handle: '@Robotik' },
      key: expect.any(String),
    });
    expect(seen[0]!.url.toLowerCase()).not.toContain('robotik');
    expect(window.location.href.toLowerCase()).not.toContain('robotik');
    expect(navigationMock.router.refresh).toHaveBeenCalled();
    expect(navigationMock.router.push).not.toHaveBeenCalled();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: O.handle.none }).value).toBe('');
  });

  it('kaynak bulunmadıysa adı denetle uyarısı; zaten kayıtlıysa öyle der', async () => {
    optOutServer({ platform: 'luma', handle: 'cal-abc', sources_paused: 0, events_hidden: 0 });
    const user = await openForm();
    const send = async () => {
      await user.selectOptions(screen.getByRole('combobox', { name: O.platform }), 'luma');
      await user.type(screen.getByRole('textbox', { name: O.handle.luma }), 'cal-abc');
      await user.click(screen.getByRole('button', { name: O.submit }));
      await user.click(await screen.findByRole('button', { name: O.dialog.confirm }));
    };
    await send();
    expect(await screen.findByText(O.result.noSource)).toBeTruthy();
    expect(screen.queryByText(O.result.cache)).toBeNull();
    optOutServer({
      platform: 'luma',
      handle: 'cal-abc',
      created: false,
      sources_paused: 0,
      events_hidden: 0,
    });
    await send();
    expect(await screen.findByRole('status', { name: O.result.existing })).toBeTruthy();
    expect(screen.queryByText(O.result.noSource)).toBeNull();
  });

  it.each([
    ['meetup', 'https://www.meetup.com/ornek', O.invalid.other],
    ['youtube', '@ornek', O.invalid.youtube],
    ['luma', 'evt-ornek', O.invalid.luma],
  ] as const)(
    'Go’nun 422 alan hatası ad alanına, %s kuralıyla bağlanır',
    async (kind, name, text) => {
      server.use(
        http.post(URL_PATH, () =>
          HttpResponse.json(
            {
              type: 'urn:koro:problem:validation_failed',
              title: 'Validation failed',
              status: 422,
              code: 'validation_failed',
              errors: [{ location: 'body.handle', message: 'is not an account name' }],
            },
            { status: 422, headers: { 'content-type': 'application/problem+json' } },
          ),
        ),
      );
      const user = await openForm();
      await user.selectOptions(screen.getByRole('combobox', { name: O.platform }), kind);
      const field = screen.getByRole('textbox', { name: O.handle[kind] });
      await user.type(field, name);
      await user.click(screen.getByRole('button', { name: O.submit }));
      await user.click(await screen.findByRole('button', { name: O.dialog.confirm }));
      await waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'));
      expect(screen.getAllByText(text, { exact: false }).length).toBeGreaterThan(0);
      expect(screen.queryByRole('status', { name: O.result.created })).toBeNull();
    },
  );

  it('boş form gönderilmez, onay penceresi açılmaz', async () => {
    const user = await openForm();
    await user.click(screen.getByRole('button', { name: O.submit }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

const SOURCE: IngestSourceDTO = {
  id: '0190a000-0000-7000-8000-0000000133a1',
  kind: 'social',
  adapter: 'instagram_public',
  url: 'https://www.instagram.com/robotik/',
  host: 'www.instagram.com',
  label: 'Robotik Instagram',
  university_id: '0190a000-0000-7000-8000-0000000133b1',
  interval_hours: 24,
  enabled: false,
  club_verified: false,
  health: 'paused',
  month_calls: 0,
  paused_reason: 'optout',
  fail_count: 0,
  zero_yield_runs: 0,
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-18T09:00:00Z',
};

describe('hesabı çıkmış kaynak', () => {
  const menuOf = async (source: IngestSourceDTO) => {
    const user = userEvent.setup();
    renderWithProviders(
      <SourceTable
        params={{}}
        first={{ items: [source] }}
        universities={{}}
        now="2026-12-18T09:00:00Z"
        empty="—"
        query={{}}
      />,
    );
    await user.click(screen.getAllByRole('button', { name: /Robotik Instagram/ })[0]!);
    const menu = await screen.findByRole('menu');
    return within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
  };

  it('satır menüsünde Sürdür yok; başka nedenle duran kaynakta var', async () => {
    expect(await menuOf(SOURCE)).toEqual([T.sources.view]);
  });

  it('yöneticinin durdurduğu kaynak sürdürülebilir', async () => {
    expect(await menuOf({ ...SOURCE, paused_reason: 'admin' })).toEqual([
      T.sources.resume,
      T.sources.interval,
    ]);
  });

  it('yan panelde neden yazar, ayar formu yok', async () => {
    const detail: IngestSourceDetailDTO = { ...SOURCE, runs: [] };
    renderWithProviders(
      <SourcePanel
        source={detail}
        closeHref={{ pathname: '/admin/toplama/kaynaklar', query: {} }}
      />,
    );
    expect(await screen.findByText(T.detail.optedOut)).toBeTruthy();
    expect(screen.getByRole('link', { name: T.detail.optedOutLink }).getAttribute('href')).toBe(
      '/admin/toplama/cikislar',
    );
    expect(screen.getByText(`Duraklatıldı: ${T.pausedReasons.optout}`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: T.detail.settings.submit })).toBeNull();
  });
});

// --- Çıkış listesi ve geri alma (WEB-135; BE-253) ---

const L = T.optOuts;
const ITEMS: SocialOptOutItemDTO[] = [
  { platform: 'instagram', handle: 'ornek.kulup', created_at: '2026-12-18T09:00:00Z', sources: 2 },
  { platform: 'luma', handle: 'cal-ornek', created_at: '2026-12-17T09:00:00Z', sources: 0 },
];

describe('çıkış listesi', () => {
  const draw = () => {
    renderWithProviders(<OptOutList params={{}} first={{ items: ITEMS }} empty={L.empty} />);
    return userEvent.setup();
  };
  const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(
      screen.getByRole('button', { name: 'Okumaya izin ver: Instagram, ornek.kulup' }),
    );
    return screen.findByRole('dialog', { name: '“ornek.kulup” yeniden okunabilsin mi?' });
  };
  const withdrawServer = (reply: SocialOptOutWithdrawalDTO) => {
    const seen: Seen[] = [];
    server.use(
      http.post(`${URL_PATH}/withdraw`, async ({ request }) => {
        seen.push({
          body: await request.json(),
          key: request.headers.get('idempotency-key'),
          url: request.url,
        });
        return HttpResponse.json(reply);
      }),
    );
    return seen;
  };

  it('satır: hesap, platform, kaynak sayısı; kaynaksız adda denetleme ipucu yalnız o satırda', () => {
    draw();
    const row = (name: string) => screen.getByRole('rowheader', { name }).closest('tr')!;
    expect(within(row('ornek.kulup')).getByText('2')).toBeTruthy();
    expect(within(row('ornek.kulup')).queryByText(L.noSource)).toBeNull();
    expect(within(row('cal-ornek')).getByText(L.noSource)).toBeTruthy();
    expect(within(row('cal-ornek')).getByText('Luma')).toBeTruthy();
  });

  it('gerekçesiz geri alınmaz; vazgeçince istek yok, odak düğmeye döner', async () => {
    const seen = withdrawServer({
      platform: 'instagram',
      handle: 'ornek.kulup',
      sources_paused: 0,
    });
    const user = draw();
    const dialog = await openDialog(user);
    for (const line of [L.withdraw.sources, L.withdraw.events]) {
      expect(within(dialog).getByText(line)).toBeTruthy();
    }
    await user.click(within(dialog).getByRole('button', { name: L.withdraw.submit }));
    const group = within(dialog).getByRole('radiogroup', { name: L.withdraw.reason });
    await waitFor(() => expect(group.getAttribute('aria-invalid')).toBe('true'));
    await user.click(within(dialog).getByRole('button', { name: L.withdraw.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Okumaya izin ver: Instagram, ornek.kulup' }),
      ),
    );
    expect(seen).toEqual([]);
  });

  it('gövdeyle gider; sonuç hiçbir şeyin açılmadığını söyler, duraklatılan kaynaklara bağlanır', async () => {
    const seen = withdrawServer({
      platform: 'instagram',
      handle: 'ornek.kulup',
      sources_paused: 2,
    });
    const user = draw();
    const dialog = await openDialog(user);
    await user.click(
      within(dialog).getByRole('radio', { name: L.withdraw.reasons.owner_returned }),
    );
    await user.click(within(dialog).getByRole('button', { name: L.withdraw.submit }));
    const panel = await screen.findByRole('status', { name: L.result.title });
    expect(
      within(panel).getByText('2 kaynak duraklatılmış bekliyor. Gizlenen kayıtlar gizli kaldı.'),
    ).toBeTruthy();
    expect(within(panel).getByRole('link', { name: L.result.sourcesLink })).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(panel).getByText(L.result.title)),
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      body: { platform: 'instagram', handle: 'ornek.kulup', reason: 'owner_returned' },
      key: expect.any(String),
    });
    expect(seen[0]!.url).not.toContain('ornek.kulup');
    expect(window.location.href).not.toContain('ornek.kulup');
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('kayıt bu arada geri alınmışsa (404) bunu söyler ve listeyi yeniler', async () => {
    server.use(
      problem('post', '/api/v1/admin/ingest/social-optouts/withdraw', {
        status: 404,
        code: 'ingest.not_found',
      }),
    );
    const user = draw();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('radio', { name: L.withdraw.reasons.mistyped }));
    await user.click(within(dialog).getByRole('button', { name: L.withdraw.submit }));
    expect(
      (await within(dialog).findAllByText(L.withdraw.notFound, { exact: false })).length,
    ).toBeGreaterThan(0);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: L.result.title })).toBeNull();
  });
});

it('sözleşmenin tür, neden, platform ve sonuç değerlerinin iki dilde de adı var', () => {
  for (const messages of [tr, en]) {
    const M = messages.admin.ingest;
    const missing = (
      [
        [IngestSourceDTOKind, M.kinds],
        [IngestRunSourceDTOKind, M.kinds],
        [IngestSourceDTOPausedReason, M.pausedReasons],
        [IngestSourceDTOFoundVia, M.matches.foundVia],
        [BulkSocialRowDTOReason, M.import.reasons],
        [IngestRunDTOOutcome, M.outcomes],
        [AdminImportedEventDTOHiddenReason, M.hiddenReasons],
        [AdminImportedEventDTOReviewReasonsItem, M.queue.reviewReasons],
        [AdminListSocialOptOutsPlatform, M.optOut.platforms],
        [AdminWithdrawOptOutInputBodyReason, M.optOuts.withdraw.reasons],
      ] as const
    ).flatMap(([values, labels]) => Object.values(values).filter((v) => !(v in labels)));
    expect(missing).toEqual([]);
  }
});
