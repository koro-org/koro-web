// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getGetCompanyStatsUrl,
  getGetOrgHomeSummaryUrl,
} from '@/lib/api/generated/endpoints/stats/stats';
import { ApiError } from '@/lib/api/http';
import { orgPanelPaths } from '@/lib/routes';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import type { OrgContext } from '../../org/server/context';
import { clubPendingView, pendingHrefs, pendingOwners, pendingView } from './pending';
import { PendingMenu, PendingMenuLoading, type PendingMenuState } from './pending-menu';
import { PendingSlot } from './pending-slot';

const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0192f0a4-1111-7000-8000-000000000001';
const paths = orgPanelPaths('company', ORG);
const RANGE = { from: '2026-11-21', to: '2026-12-20' };
const hrefs = pendingHrefs(paths, RANGE);
const T = tr.company.pending;
const both = (payment: number, deliveries: number, more = false) => [
  { key: 'orders_awaiting_payment' as const, count: payment, more: false },
  { key: 'deliveries_to_confirm' as const, count: deliveries, more },
];

/** Menüde çizilen hâl (gizli olmayan). */
function shown(...args: Parameters<typeof pendingView>): PendingMenuState {
  const view = pendingView(...args);
  if (view.kind === 'gizli') throw new Error('gizli');
  return view;
}

beforeEach(() => {
  read.mockReset();
  navigationMock.router.refresh.mockReset();
});

describe('bekleyenler modeli (saf)', () => {
  it('iki iş de 0 → yok; biri dolu → yalnız o satır; şirket dışı anahtar sayılmaz', () => {
    expect(pendingView(both(0, 0))).toEqual({ kind: 'bos' });
    expect(pendingView(both(0, 3, true))).toEqual({
      kind: 'dolu',
      eksik: false,
      rows: [{ key: 'deliveries_to_confirm', count: 3, more: true }],
    });
    expect(pendingView([{ key: 'membership_requests', count: 2, more: false }])).toEqual({
      kind: 'gizli',
    });
    expect(pendingView([])).toEqual({ kind: 'gizli' });
    expect(pendingView(undefined)).toEqual({ kind: 'gizli' });
  });

  it('teslim bekleyen kalem üçüncü satır; okunamazsa eksik, uygulanmazsa satır yok', () => {
    expect(pendingView(both(0, 0), 2)).toEqual({
      kind: 'dolu',
      eksik: false,
      rows: [{ key: 'deliveries_pending', count: 2, more: false }],
    });
    expect(pendingView(both(0, 0), 0)).toEqual({ kind: 'bos' });
    expect(pendingView(both(0, 0), undefined)).toEqual({ kind: 'bos' });
    expect(pendingView(both(0, 0), 'hata')).toEqual({ kind: 'eksik' });
    expect(pendingView(both(1, 0), 'hata')).toEqual({
      kind: 'dolu',
      eksik: true,
      rows: [{ key: 'orders_awaiting_payment', count: 1, more: false }],
    });
    expect(pendingView([], 3)).toEqual({ kind: 'gizli' });
  });

  it('yanıt eksikse "yok" demez', () => {
    const [payment] = both(0, 0);
    expect(pendingView([payment!])).toEqual({ kind: 'eksik' });
    expect(pendingView([{ ...payment!, count: 2 }])).toEqual({
      kind: 'dolu',
      eksik: true,
      rows: [{ key: 'orders_awaiting_payment', count: 2, more: false }],
    });
  });

  it('kulüp (WEB-197): yalnız Go’nun verdiği işler; 0 → yok, hiçbiri verilmediyse menü yok', () => {
    const todo = (key: never, count: number, more = false) => ({ key, count, more });
    const requests = todo('membership_requests' as never, 2);
    const suggestions = todo('event_suggestions' as never, 100, true);
    const payout = todo('payout_account_missing' as never, 0);
    expect(clubPendingView([payout, suggestions, requests])).toEqual({
      kind: 'dolu',
      eksik: false,
      rows: [requests, suggestions],
    });
    expect(clubPendingView([payout])).toEqual({ kind: 'bos' });
    expect(clubPendingView([])).toEqual({ kind: 'gizli' });
    expect(clubPendingView(both(1, 1))).toEqual({ kind: 'gizli' });
    const club = orgPanelPaths('club', ORG);
    expect(pendingHrefs(club)).toMatchObject({
      membership_requests: `${club.members}?durum=pending`,
      event_suggestions: club.importedEvents,
      orders_to_deliver: club.sales,
      payout_account_missing: club.payments,
    });
  });

  it('bağlantılar (WEB-163 filtreleri): ödeme bekleyen sekmesi, tarihsiz onay, dönemli teslim bekleyen, zamanı gelen adımlar', () => {
    expect(hrefs).toMatchObject({
      orders_awaiting_payment: `${paths.company.orders}?durum=awaiting_payment`,
      deliveries_to_confirm: `${paths.company.orders}?teslim=marked`,
      deliveries_pending: `${paths.company.orders}?teslim=pending&baslangic=2026-11-21&bitis=2026-12-20`,
      pipeline_due: `${paths.company.pipeline}?gorunum=liste&adim=bugun&sirala=sonraki-adim`,
    });
  });

  it('adım (WEB-188): kendi grubu; ticaret işi olmadan da menü çizilir, en sonda', () => {
    const due = (count: number) => ({ key: 'pipeline_due' as const, count, more: false });
    expect(pendingView([due(2)])).toEqual({
      kind: 'dolu',
      eksik: false,
      rows: [{ key: 'pipeline_due', count: 2, more: false }],
    });
    expect(pendingView([due(0)])).toEqual({ kind: 'bos' });
    expect(pendingView([...both(1, 0), due(3)], 2)).toEqual({
      kind: 'dolu',
      eksik: false,
      rows: [
        { key: 'orders_awaiting_payment', count: 1, more: false },
        { key: 'deliveries_pending', count: 2, more: false },
        { key: 'pipeline_due', count: 3, more: false },
      ],
    });
    // Adım tek başına: istatistik sayısı (ticaret yok) satır olmaz.
    expect(pendingView([due(0)], 4)).toEqual({ kind: 'bos' });
  });
});

describe('bekleyenler menüsü', () => {
  it('bekleyen varken nokta ve sayılı ad; klavyeyle açılır, satırlar bağlantı, Esc kapatır', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PendingMenu state={shown(both(1, 3, true), 2)} hrefs={hrefs} />);
    const trigger = screen.getByRole('button', {
      name: 'Bekleyenler: 2 iş, ayrıca satıcının teslimi bekleniyor',
    });
    expect(screen.getByTestId('bekleyen-noktasi').getAttribute('aria-hidden')).toBe('true');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.focus();
    await user.keyboard('{Enter}');
    const box = await screen.findByRole('dialog', { name: T.title });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const links = within(box).getAllByRole('link');
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Ödeme bekleyen 1 sipariş', hrefs.orders_awaiting_payment],
      ['Teslimi onaylanacak 3+ kalem', hrefs.deliveries_to_confirm],
      [`Teslim bekleyen 2 kalem · son 30 gün${T.waiting}`, hrefs.deliveries_pending],
    ]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('noktanın sahibi (E45): şirketin işi varsa dolu kırmızı; yalnız satıcının teslimi bekleniyorsa sarı halka ve ayrı ad', () => {
    const due = { key: 'pipeline_due' as const, count: 1, more: false };
    const cases: [Parameters<typeof shown>, string, string][] = [
      [[both(1, 0)], 'sirket', 'Bekleyenler: 1 iş'],
      [[both(0, 1)], 'sirket', 'Bekleyenler: 1 iş'],
      [[[...both(0, 0), due]], 'sirket', 'Bekleyenler: 1 iş'],
      [
        [[...both(1, 0), due], 4],
        'sirket',
        'Bekleyenler: 2 iş, ayrıca satıcının teslimi bekleniyor',
      ],
      [[both(0, 0), 4], 'satici', 'Bekleyenler: yalnız satıcının teslimi bekleniyor'],
    ];
    for (const [args, owner, name] of cases) {
      const { unmount } = renderWithProviders(<PendingMenu state={shown(...args)} hrefs={hrefs} />);
      expect(screen.getByRole('button', { name })).toBeTruthy();
      const dot = screen.getByTestId('bekleyen-noktasi');
      expect(dot.dataset.sahip).toBe(owner);
      expect(dot.classList.contains('bg-destructive')).toBe(owner === 'sirket');
      expect(dot.classList.contains('bg-koro-limon')).toBe(owner === 'satici');
      unmount();
    }
    expect(pendingOwners([])).toEqual({ own: 0, seller: false });
  });

  it('bağlantıya basınca kutu kapanır', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PendingMenu state={shown(both(1, 0))} hrefs={hrefs} />);
    await user.click(screen.getByRole('button', { name: 'Bekleyenler: 1 iş' }));
    const link = await screen.findByRole('link', { name: 'Ödeme bekleyen 1 sipariş' });
    // jsdom sayfa değiştiremez: bağlantının varsayılan gezinmesi durdurulur, menünün kendi tıklaması çalışır.
    link.addEventListener('click', (event) => event.preventDefault());
    await user.click(link);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('bekleyen yoksa nokta yok, "Bekleyen işin yok."', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PendingMenu state={shown(both(0, 0))} hrefs={hrefs} />);
    expect(screen.queryByTestId('bekleyen-noktasi')).toBeNull();
    await user.click(screen.getByRole('button', { name: T.label.none }));
    expect(await screen.findByText(T.empty)).toBeTruthy();
  });

  it('eksik yanıtta "yok" denmez; okunan satır ve not görünür', async () => {
    const user = userEvent.setup();
    const [payment] = both(0, 0);
    const { unmount } = renderWithProviders(
      <PendingMenu state={shown([payment!])} hrefs={hrefs} />,
    );
    expect(screen.queryByTestId('bekleyen-noktasi')).toBeNull();
    await user.click(screen.getByRole('button', { name: T.title }));
    expect(await screen.findByText(T.partial)).toBeTruthy();
    expect(screen.queryByText(T.empty)).toBeNull();
    unmount();
    renderWithProviders(<PendingMenu state={shown([{ ...payment!, count: 2 }])} hrefs={hrefs} />);
    await user.click(screen.getByRole('button', { name: 'Bekleyenler: 1 iş' }));
    expect(await screen.findByText(T.partial)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ödeme bekleyen 2 sipariş' })).toBeTruthy();
  });

  it('okunamadıysa hata ve Tekrar dene (sayfayı yeniler); nokta yok', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PendingMenu state={{ kind: 'hata' }} hrefs={hrefs} />);
    expect(screen.queryByTestId('bekleyen-noktasi')).toBeNull();
    await user.click(screen.getByRole('button', { name: T.label.error }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(T.error);
    expect(screen.queryByText(T.empty)).toBeNull();
    await user.click(within(alert).getByRole('button', { name: T.retry }));
    expect(navigationMock.router.refresh).toHaveBeenCalledOnce();
  });

  it('yükleniyor: tıklanamaz, ekran okuyucuya "yükleniyor"', () => {
    renderWithProviders(<PendingMenuLoading />);
    expect(screen.getByRole('status', { name: T.label.loading })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('İngilizce metinler', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PendingMenu state={shown(both(1, 1))} hrefs={hrefs} />, {
      locale: 'en',
    });
    await user.click(screen.getByRole('button', { name: 'Pending: 2 tasks' }));
    expect(await screen.findByRole('dialog', { name: en.company.pending.title })).toBeTruthy();
    expect(screen.getByRole('link', { name: '1 deliveries to confirm' })).toBeTruthy();
  });
});

describe('kabuktaki bekleyenler yuvası (sunucu)', () => {
  const ctx = { orgId: ORG, paths } as unknown as OrgContext;
  const summaryUrl = getGetOrgHomeSummaryUrl(ORG);
  const statsUrl = getGetCompanyStatsUrl(ORG, RANGE);
  const draw = async () =>
    renderWithProviders(
      ((await resolveServerTree(<PendingSlot ctx={ctx} />)) as ReactElement | null) ?? <></>,
    );
  function answer(todos: ReturnType<typeof both> | [], stats: number | 'hata' | 'yok' = 0) {
    read.mockImplementation(async (path: string) => {
      if (path === summaryUrl) {
        return { status: 200, data: { org_kind: 'company', range: RANGE, todos } };
      }
      if (path === statsUrl) {
        if (stats === 'hata') throw new ApiError(503, { code: 'unavailable' });
        if (stats === 'yok') throw new ApiError(403, { code: 'forbidden' });
        return { status: 200, data: { range: RANGE, sponsorship: { awaiting_delivery: stats } } };
      }
      throw new Error(path);
    });
  }

  it('özeti, sonra özetin dönemiyle istatistiği okur; teslim bekleyen satırı dönemli listeye gider', async () => {
    answer(both(1, 0), 2);
    const user = userEvent.setup();
    await draw();
    expect(read.mock.calls.map(([path]) => path)).toEqual([summaryUrl, statsUrl]);
    await user.click(
      screen.getByRole('button', {
        name: 'Bekleyenler: 1 iş, ayrıca satıcının teslimi bekleniyor',
      }),
    );
    expect(
      (
        await screen.findByRole('link', { name: /^Teslim bekleyen 2 kalem · son 30 gün/ })
      ).getAttribute('href'),
    ).toBe(`${paths.company.orders}?teslim=pending&baslangic=${RANGE.from}&bitis=${RANGE.to}`);
  });

  it('işe alım rolü (WEB-188): yalnız adım, istatistik okunmaz; satır izlenenler listesine', async () => {
    read.mockImplementation(async (path: string) => {
      if (path === summaryUrl) {
        return {
          status: 200,
          data: {
            org_kind: 'company',
            range: RANGE,
            todos: [{ key: 'pipeline_due', count: 3, more: false }],
          },
        };
      }
      throw new Error(path);
    });
    const user = userEvent.setup();
    await draw();
    expect(read.mock.calls.map(([path]) => path)).toEqual([summaryUrl]);
    await user.click(screen.getByRole('button', { name: 'Bekleyenler: 1 iş' }));
    expect(
      (await screen.findByRole('link', { name: 'Zamanı gelen 3 adım' })).getAttribute('href'),
    ).toBe(hrefs.pipeline_due);
  });

  it('Go 403 ya da şirket işi yok → menü yok, istatistik okunmaz', async () => {
    read.mockRejectedValueOnce(new ApiError(403, { code: 'forbidden' }));
    const { container } = await draw();
    expect(container.textContent).toBe('');
    expect(screen.queryByRole('button')).toBeNull();
    answer([]);
    await draw();
    expect(screen.queryByRole('button')).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it.each(['company', 'club'] as const)(
    'MFA eksikse menü yok, "yüklenemedi" de denmez: uyarı sayfanın kendisinde (%s, WEB-207)',
    async (kind) => {
      read.mockRejectedValue(new ApiError(403, { code: 'authz.mfa_required' }));
      const slot = { orgId: ORG, kind, paths: orgPanelPaths(kind, ORG) } as unknown as OrgContext;
      expect(await resolveServerTree(<PendingSlot ctx={slot} />)).toBeNull();
      expect(read).toHaveBeenCalledOnce();
    },
  );

  it('istatistik okunamazsa "yok" denmez; istatistik yetkisi yoksa yalnız özet', async () => {
    const user = userEvent.setup();
    answer(both(0, 0), 'hata');
    const { unmount } = await draw();
    await user.click(screen.getByRole('button', { name: T.title }));
    expect(await screen.findByText(T.partial)).toBeTruthy();
    expect(screen.queryByText(T.empty)).toBeNull();
    unmount();
    answer(both(0, 0), 'yok');
    await draw();
    expect(screen.getByRole('button', { name: T.label.none })).toBeTruthy();
  });

  it('Go 5xx kabuğu düşürmez: "yüklenemedi", "yok" denmez', async () => {
    read.mockRejectedValue(new ApiError(503, { code: 'unavailable' }));
    await draw();
    expect(screen.getByRole('button', { name: T.label.error })).toBeTruthy();
  });

  it('kulüp (WEB-197): yalnız özet okunur; satırlar kulübün sayfalarına; Go 404 → menü yok', async () => {
    const club = orgPanelPaths('club', ORG);
    const ctx = { orgId: ORG, kind: 'club', paths: club } as unknown as OrgContext;
    const todos = [
      { key: 'membership_requests', count: 2, more: false },
      { key: 'payout_account_missing', count: 1, more: false },
    ];
    read.mockResolvedValue({ status: 200, data: { org_kind: 'club', range: RANGE, todos } });
    const drawClub = async () =>
      renderWithProviders((await resolveServerTree(<PendingSlot ctx={ctx} />)) as ReactElement);
    const { unmount } = await drawClub();
    expect(read.mock.calls.map(([path]) => path)).toEqual([getGetOrgHomeSummaryUrl(ORG)]);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Bekleyenler: 2 iş' }));
    expect(
      screen.getByRole('link', { name: 'Kararını bekleyen 2 üyelik isteği' }).getAttribute('href'),
    ).toBe(`${club.members}?durum=pending`);
    expect(
      screen.getByRole('link', { name: T.rows.payout_account_missing }).getAttribute('href'),
    ).toBe(club.payments);
    unmount();
    read.mockRejectedValue(new ApiError(404, { code: 'not_found' }));
    await drawClub();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
