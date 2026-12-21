// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTranslator } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { pendingHrefs } from '@/features/company/home/pending';
import { PendingSlot } from '@/features/company/home/pending-slot';
import type { OrgContext } from '@/features/org/server/context';
import { getListOrgPurchaseLinesMockHandler } from '@/lib/api/generated/endpoints/orders/orders.msw';
import {
  getGetCompanyStatsUrl,
  getGetOrgHomeSummaryUrl,
} from '@/lib/api/generated/endpoints/stats/stats';
import type { CompanyStats, OrderLineDTO, PurchaseLineDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { orgPanelPaths } from '@/lib/routes';
import tr from '@/messages/tr.json';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { OrderDetail } from './order-detail';

const { read, context } = vi.hoisted(() => ({ read: vi.fn(), context: vi.fn() }));
vi.mock('@/features/org/server/context', () => ({ openOrgPage: context }));
vi.mock('@/lib/api/server', async () => ({
  ApiError: (await import('@/lib/api/http')).ApiError,
  serverFetch: read,
}));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));

const { default: Orders } = await import('@/app/[locale]/(org)/sirket/[org]/siparisler/page');
const ORG = '0190a000-0000-7000-8000-00000000c001';
const paths = orgPanelPaths('company', ORG);
const params = Promise.resolve({ locale: 'tr', org: ORG });
const owner = {
  orgId: ORG,
  paths,
  org: { status: 'active' },
  management: true,
  role: 'company_owner',
};
const range = { from: '2025-11-03', to: '2025-12-02' };
const first: PurchaseLineDTO = {
  line_id: '0190a000-0000-7000-8000-0000000000f1',
  order_id: '0190a000-0000-7000-8000-0000000000b1',
  order_no: 'KR-2025-000201',
  placed_at: '2025-11-26T22:00:00Z',
  title_snapshot: 'Kariyer standı',
  order_status: 'awaiting_payment',
  fulfillment_status: 'pending',
};
const second = {
  ...first,
  line_id: '0190a000-0000-7000-8000-0000000000f2',
  title_snapshot: 'Atölye paketi',
};

beforeEach(() => {
  context.mockResolvedValue(owner);
  read.mockReset();
});

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
}

/** Üst çubuktaki bekleyenler (WEB-167): yuva çizilir, kutu açılır; satır bağlantıları buradan. */
async function menu(pending: number, marked: number, todo = marked, legacy = false) {
  const stats: CompanyStats = {
    range,
    audience: { active_segments: 0, segments: [] },
    posts: { published: 0, targeted: 0, likes: 0, saves: 0 },
    dispatches: {
      count: 0,
      by_status: [],
      eligible: { count: null, below_threshold: true },
      sent: { count: null, below_threshold: true },
    },
    contact_requests: { sent: 0, by_status: [], acceptance_rate: null },
    package: [],
    sponsorship: {
      orders: 1,
      by_status: [],
      lines: 2,
      by_fulfillment: [
        { key: 'pending', count: 2 - marked },
        { key: 'marked', count: marked },
      ],
      awaiting_delivery: pending,
      awaiting_confirmation: marked,
      delivered: 0,
      event_count: 0,
      events: [],
    },
  };
  read.mockImplementation(async (path: string) => {
    if (path === getGetCompanyStatsUrl(ORG, range)) {
      return {
        status: 200,
        data: legacy
          ? { ...stats, sponsorship: { ...stats.sponsorship, awaiting_delivery: undefined } }
          : stats,
      };
    }
    if (path === getGetOrgHomeSummaryUrl(ORG)) {
      return {
        status: 200,
        data: {
          org_kind: 'company',
          range,
          todos: [
            { key: 'orders_awaiting_payment', count: 0, more: false },
            { key: 'deliveries_to_confirm', count: todo, more: false },
          ],
        },
      };
    }
    throw new Error(path);
  });
  const view = await draw(<PendingSlot ctx={owner as unknown as OrgContext} />);
  await userEvent.setup().click(screen.getByRole('button', { name: /^Bekleyenler/ }));
  await screen.findByRole('dialog');
  return view;
}

async function open(href: string) {
  const url = new URL(href, 'https://koro.example');
  expect(url.pathname).toBe(paths.company.orders);
  const search = Object.fromEntries(url.searchParams);
  return draw(<Orders params={params} searchParams={Promise.resolve(search)} />);
}

function readLines(items: PurchaseLineDTO[], next_cursor?: string) {
  read.mockReset().mockResolvedValue({ status: 200, data: { items, next_cursor } });
}

function query() {
  expect(read).toHaveBeenCalledOnce();
  const url = new URL(read.mock.calls[0]![0], 'https://koro.example');
  expect(url.pathname).toBe(`/api/v1/orgs/${ORG}/purchase-lines`);
  return Object.fromEntries(url.searchParams);
}

describe('üst çubuktaki bekleyenlerden sipariş kalemlerine', () => {
  const pendingName = (n: number) => new RegExp(`^Teslim bekleyen ${n} kalem · son 30 gün`);
  const confirmName = (n: number) => `Teslimi onaylanacak ${n} kalem`;

  it('onay yokken iki teslim aynı siparişte de ayrı açılır, aralık ve ödeme durumu korunur', async () => {
    const view = await menu(2, 0);
    expect(screen.queryByRole('link', { name: /Teslimi onaylanacak/ })).toBeNull();
    const href = screen.getByRole('link', { name: pendingName(2) }).getAttribute('href')!;
    expect(href).toBe(pendingHrefs(paths, range).deliveries_pending);
    view.unmount();
    readLines([first, second]);
    await open(href);
    expect(query()).toEqual({ fulfillment_status: 'pending', ...range, limit: '25' });
    expect(
      screen.getByRole('heading', { level: 2, name: 'Teslim bekleyen kalemler' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Ödeme bekliyor')).toHaveLength(2);
    for (const line of [first, second]) {
      expect(screen.getByRole('link', { name: line.title_snapshot }).getAttribute('href')).toBe(
        `${paths.company.order(line.order_id)}#kalem-${line.line_id}`,
      );
    }
    expect(screen.getByRole('link', { name: 'Tüm siparişleri gör' }).getAttribute('href')).toBe(
      paths.company.orders,
    );
  });

  it('bir kalem onaya geçtiğinde teslim bekleyen dönemle, onay tüm tarihlerle yalnız marked listeler', async () => {
    const view = await menu(1, 1);
    const todo = screen.getByRole('link', { name: confirmName(1) }).getAttribute('href')!;
    expect(screen.getByRole('link', { name: pendingName(1) }).getAttribute('href')).toContain(
      'teslim=pending',
    );
    view.unmount();
    readLines([{ ...first, fulfillment_status: 'marked', order_status: 'in_fulfilment' }]);
    const list = await open(todo);
    expect(query()).toEqual({ fulfillment_status: 'marked', limit: '25' });
    const table = within(screen.getByRole('table'));
    expect(table.getByRole('link', { name: first.title_snapshot }).getAttribute('href')).toBe(
      `${paths.company.order(first.order_id)}#onay-${first.line_id}`,
    );
    expect(table.queryByText(second.title_snapshot)).toBeNull();
    list.unmount();
    readLines([]);
    await open(todo);
    expect(screen.getByText(tr.purchases.orders.delivery.empty)).toBeTruthy();
  });

  it('Siparişler’in başlığından da açılır (E51): tarihsiz, bütün açık kalemler', async () => {
    readLines([]);
    const list = await open(paths.company.orders);
    const href = screen
      .getByRole('link', { name: 'Teslim bekleyen kalemler' })
      .getAttribute('href')!;
    expect(href).toBe(`${paths.company.orders}?teslim=pending`);
    list.unmount();
    readLines([first]);
    await open(href);
    expect(query()).toEqual({ fulfillment_status: 'pending', limit: '25' });
  });

  it('kapanmış kalemlerin geçmiş durumunu açık iş saymaz', async () => {
    await menu(0, 0);
    expect(screen.getByText(tr.company.pending.empty)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Teslim bekleyen|Teslimi onaylanacak/ })).toBeNull();
  });

  it('önceki dönemdeki açık iş ayrıdır, eski sunucuda teslim bekleyen satırı olmaz', async () => {
    const view = await menu(2, 0, 1);
    expect(screen.getByRole('link', { name: confirmName(1) }).getAttribute('href')).toBe(
      `${paths.company.orders}?teslim=marked`,
    );
    expect(screen.getByRole('link', { name: pendingName(2) })).toBeTruthy();
    view.unmount();
    await menu(1, 1, 1, true);
    expect(screen.queryByRole('link', { name: /Teslim bekleyen/ })).toBeNull();
    expect(screen.getByRole('link', { name: confirmName(1) })).toBeTruthy();
  });

  it('devam sayfası aynı kalem ve tarih süzgeçleriyle okunur', async () => {
    const seen: URL[] = [];
    server.use(
      getListOrgPurchaseLinesMockHandler(({ request }) => {
        seen.push(new URL(request.url));
        return { items: [second] };
      }),
    );
    readLines([first], 'c1');
    await open(`${paths.company.orders}?teslim=pending&baslangic=${range.from}&bitis=${range.to}`);
    await userEvent.setup().click(screen.getByRole('button', { name: tr.forms.loadMore }));
    expect(await screen.findByRole('link', { name: second.title_snapshot })).toBeTruthy();
    expect(Object.fromEntries(seen[0]!.searchParams)).toEqual({ ...query(), cursor: 'c1' });
  });

  it('eksik tarih bütün dönemlere genişlemez, rol kapısı ve Go erişim hatası korunur', async () => {
    const href = `${paths.company.orders}?teslim=marked`;
    const invalid = await open(`${href}&bitis=${range.to}`);
    expect(screen.getByRole('alert').textContent).toBe(tr.purchases.orders.delivery.invalidRange);
    invalid.unmount();
    context.mockResolvedValueOnce({ ...owner, role: 'recruiter' });
    const blocked = await open(href);
    expect(read).not.toHaveBeenCalled();
    expect(screen.queryByRole('table')).toBeNull();
    blocked.unmount();
    read.mockRejectedValueOnce(new ApiError(403, { code: 'forbidden' }));
    await open(href);
    expect(screen.getByRole('heading', { name: tr.org.forbidden.title })).toBeTruthy();
    expect(screen.queryByText(tr.purchases.orders.delivery.empty)).toBeNull();
  });
});

describe('alıcı siparişinde teslim onayı', () => {
  const marked: OrderLineDTO = {
    line_id: first.line_id,
    offering_id: first.line_id,
    title_snapshot: first.title_snapshot,
    quantity: 1,
    deliverables: [],
    seller: { name: 'Kariyer Kulübü', org_id: ORG },
    fulfillment_status: 'marked',
    has_fulfillment_evidence: false,
    unit_price_amount: 10000,
    gross_amount: 12000,
    net_amount: 10000,
    payable_amount: 12000,
    buyer_fee_amount: 0,
    vat_rate_bp: 2000,
    vat_amount: 2000,
    vat_withheld_amount: 0,
  };

  function detail(lines: OrderLineDTO[]) {
    return renderWithProviders(
      <OrderDetail
        admin
        suspended={false}
        paymentHref="/odeme"
        refundHref="/iade"
        offeringsHref="/teklifler"
        order={{
          order_id: first.order_id,
          order_no: first.order_no,
          placed_at: first.placed_at,
          view: 'buyer',
          status: 'partially_refunded',
          currency: 'TRY',
          lines,
        }}
      />,
    );
  }

  it.each([false, undefined])(
    'marked satırda açık iş bilgisi %s ise yalnız satıcı bildirimi görünür',
    (flag) => {
      detail([
        { ...marked, awaiting_confirmation: flag },
        {
          ...marked,
          line_id: second.line_id,
          title_snapshot: second.title_snapshot,
          awaiting_confirmation: true,
        },
      ]);
      expect(screen.getByText(tr.purchases.order.fulfillment.reported)).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Onayını bekleyen 1 kalem var.' })).toBeTruthy();
      expect(
        screen.getByRole('button', { name: tr.purchases.order.dialogs.confirm }).closest('li')?.id,
      ).toBe(`onay-${second.line_id}`);
      expect(
        screen.getByRole('button', { name: tr.purchases.order.dialogs.dispute }).closest('li')?.id,
      ).toBe(`onay-${second.line_id}`);
      expect(document.getElementById(`kalem-${first.line_id}`)).toBeTruthy();
    },
  );

  it('reddedilmiş kanıtta onay sunmaz, itiraz açık kalır', () => {
    detail([
      {
        ...marked,
        awaiting_confirmation: true,
        has_fulfillment_evidence: true,
        fulfillment_evidence_file_state: 'rejected',
      },
    ]);
    expect(screen.queryByRole('button', { name: tr.purchases.order.dialogs.confirm })).toBeNull();
    expect(screen.getByRole('button', { name: tr.purchases.order.dialogs.dispute })).toBeTruthy();
  });
});
