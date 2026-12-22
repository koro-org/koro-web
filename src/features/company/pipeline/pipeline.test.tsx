// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PipelineItemDTO, PipelineTimelineEntryDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { pipelineItem } from '@/test/fixtures/pipeline';
import { navigationMock } from '@/test/navigation-mock';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { ItemDetail } from './components/item-detail';
import { EXPORT_FALLBACK_NAME, PipelineExport } from './components/pipeline-export';
import { PipelineBoard } from './components/pipeline-board';
import { TrackingBlock } from './components/tracking-block';
import type { TrackingSummary } from './tracking';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const T = tr.company.pipeline;
const ORG = '0192f0a4-1111-7000-8000-000000000001';
const ITEMS = `/api/v1/orgs/${ORG}/pipeline/items`;
const TODAY = '2026-12-21';

type Sent = { method: string; url: string; ifMatch: string | null; body: unknown };

/** Kaydın okuması (ETag'li) ve düzenlemesi (If-Match'i ve gövdesi kaydedilir; yanıt gövdeye göre yeni kayıt). */
function itemApi(item: PipelineItemDTO, { stale = false }: { stale?: boolean } = {}) {
  const sent: Sent[] = [];
  server.use(
    http.get(`*${ITEMS}/:id`, () =>
      HttpResponse.json(stale ? { ...item, updated_at: '2026-12-20T23:00:00Z' } : item, {
        headers: { ETag: '"v1"' },
      }),
    ),
    http.patch(`*${ITEMS}/:id`, async ({ request }) => {
      const body = (await request.json()) as Record<string, string>;
      sent.push({
        method: 'PATCH',
        url: request.url,
        ifMatch: request.headers.get('If-Match'),
        body,
      });
      if (request.headers.get('If-Match') !== '"v1"') {
        return HttpResponse.json(
          {
            type: 'urn:koro:problem:precondition_failed',
            code: 'precondition_failed',
            status: 412,
          },
          { status: 412, headers: { 'Content-Type': 'application/problem+json' } },
        );
      }
      return HttpResponse.json(
        { ...item, ...body, updated_at: '2026-12-21T12:00:00Z' },
        { headers: { ETag: '"v2"' } },
      );
    }),
  );
  return sent;
}

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
  navigationMock.router.push.mockClear();
});

describe('izlenenler panosu (WEB-187)', () => {
  const items = [
    pipelineItem(1, {
      next_step: 'Kulübü ara',
      next_step_on: '2026-12-20',
      overdue: true,
      assignee: { user_id: 'u1', display_name: 'Ayşe K.' },
    }),
    pipelineItem(2, { stage: 'contacted' }),
  ];
  const counts = { interested: 1, contacted: 1, negotiating: 0, won: 4, lost: 0 };

  it('beş aşama sütunu Go sayılarıyla; kartta sorumlu, gecikmiş sonraki adım; kapalı sütun daraltılmış', () => {
    renderWithProviders(<PipelineBoard orgId={ORG} items={items} counts={counts} today={TODAY} />);
    for (const stage of Object.values(T.stages)) {
      expect(screen.getByRole('heading', { level: 2, name: new RegExp(`^${stage}`) })).toBeTruthy();
    }
    const won = screen.getByRole('region', { name: /^Anlaşıldı/ });
    expect(within(won).getByText('4')).toBeTruthy();
    expect(
      within(won)
        .getByRole('button', { name: /Göster/ })
        .getAttribute('aria-expanded'),
    ).toBe('false');
    const interested = screen.getByRole('region', { name: /^İlgileniliyor/ });
    expect(within(interested).getByRole('link', { name: 'Etkinlik 1' })).toBeTruthy();
    expect(within(interested).getByText('Sorumlu: Ayşe K.')).toBeTruthy();
    expect(within(interested).getByText(/Sonraki adım: Kulübü ara/).textContent).toContain(
      T.overdue,
    );
  });

  it('klavye: "Aşamayı değiştir" menüsüyle taşır (If-Match), sayaçlar ve odak güncellenir, sonuç duyurulur', async () => {
    const user = userEvent.setup();
    const sent = itemApi(items[0]!);
    renderWithProviders(<PipelineBoard orgId={ORG} items={items} counts={counts} today={TODAY} />);
    const trigger = screen.getByRole('button', { name: 'Aşamayı değiştir: Etkinlik 1' });
    trigger.focus();
    await user.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitemradio', { name: T.stages.negotiating }));
    const negotiating = screen.getByRole('region', { name: /^Görüşülüyor/ });
    await waitFor(() =>
      expect(within(negotiating).getByRole('link', { name: 'Etkinlik 1' })).toBeTruthy(),
    );
    expect(sent).toEqual([
      expect.objectContaining({ ifMatch: '"v1"', body: { stage: 'negotiating' } }),
    ]);
    expect(within(negotiating).getByText('1')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      '“Etkinlik 1” Görüşülüyor aşamasına taşındı.',
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(negotiating).getByRole('button', { name: 'Aşamayı değiştir: Etkinlik 1' }),
      ),
    );
  });

  it('Vazgeçildi: pencere nedeni sorar, neden gövdeye girer, kapalı sütun açılır', async () => {
    const user = userEvent.setup();
    const sent = itemApi(items[1]!);
    renderWithProviders(<PipelineBoard orgId={ORG} items={items} counts={counts} today={TODAY} />);
    await user.click(screen.getByRole('button', { name: 'Aşamayı değiştir: Etkinlik 2' }));
    await user.click(await screen.findByRole('menuitemradio', { name: T.stages.lost }));
    const dialog = await screen.findByRole('dialog', { name: T.lostDialog.title });
    await user.selectOptions(within(dialog).getByLabelText(T.fields.lostReason), 'budget');
    await user.click(within(dialog).getByRole('button', { name: T.lostDialog.confirm }));
    const lost = screen.getByRole('region', { name: /^Vazgeçildi/ });
    await waitFor(() =>
      expect(within(lost).getByRole('link', { name: 'Etkinlik 2' })).toBeTruthy(),
    );
    expect(sent[0]?.body).toEqual({ stage: 'lost', lost_reason: 'budget' });
  });

  it('kayıt arada değişmişse taşımaz, uyarır', async () => {
    const user = userEvent.setup();
    const sent = itemApi(items[0]!, { stale: true });
    renderWithProviders(<PipelineBoard orgId={ORG} items={items} counts={counts} today={TODAY} />);
    await user.click(screen.getByRole('button', { name: 'Aşamayı değiştir: Etkinlik 1' }));
    await user.click(await screen.findByRole('menuitemradio', { name: T.stages.contacted }));
    expect((await screen.findByRole('alert')).textContent).toContain('sen bakarken değişti');
    expect(sent).toEqual([]);
  });
});

describe('takvim yan panelinde İzleme bloğu (WEB-187)', () => {
  const EVENT = '0192f0a4-3333-7000-8000-000000000001';

  function members() {
    server.use(
      http.get(`*/api/v1/orgs/${ORG}/members`, () =>
        HttpResponse.json({
          items: [
            {
              membership_id: 'm1',
              role: 'recruiter',
              status: 'active',
              user: { user_id: 'u1', first_name: 'Ayşe', last_name: 'Kaya' },
            },
          ],
        }),
      ),
    );
  }

  it('"İzlemeye al" kaydı açar, düzenleyici gelir; aşama değişince takvime bildirilir', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const item = pipelineItem(1);
    let created: unknown;
    let idempotency: string | null = null;
    server.use(
      http.post(`*${ITEMS}`, async ({ request }) => {
        created = await request.json();
        idempotency = request.headers.get('Idempotency-Key');
        return HttpResponse.json(item, { status: 201, headers: { ETag: '"v1"' } });
      }),
    );
    itemApi(item);
    members();
    function Harness() {
      const [summary, setSummary] = useState<TrackingSummary>();
      return (
        <TrackingBlock
          orgId={ORG}
          eventId={EVENT}
          summary={summary}
          onChange={(next) => {
            onChange(next);
            setSummary(next);
          }}
        />
      );
    }
    renderWithProviders(<Harness />);
    expect(screen.getByText(T.tracking.startHint)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: T.tracking.start }));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: item.item_id, stage: 'interested' }),
      ),
    );
    expect(created).toEqual({ event_id: EVENT });
    expect(idempotency).toBeTruthy();

    const stage = await screen.findByLabelText(T.fields.stage);
    expect(screen.getByRole('option', { name: 'Ayşe Kaya' })).toBeTruthy();
    expect(screen.getByText(T.notes.kvkk)).toBeTruthy();
    expect(screen.getByRole('link', { name: T.tracking.openCard }).getAttribute('href')).toBe(
      `/sirket/${ORG}/etkinlikler/takip/${item.item_id}`,
    );
    await user.selectOptions(stage, 'contacted');
    await user.click(screen.getByRole('button', { name: T.fields.save }));
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ itemId: item.item_id, stage: 'contacted' }),
      ),
    );
  });

  it('409 pipeline.item_exists: kayıt etkinlikle bulunup açılır', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const item = pipelineItem(2, { stage: 'negotiating' });
    server.use(
      problem('post', ITEMS, { code: 'pipeline.item_exists', status: 409 }),
      http.get(`*${ITEMS}`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('event_id')).toBe(EVENT);
        return HttpResponse.json({ items: [item] });
      }),
    );
    renderWithProviders(
      <TrackingBlock orgId={ORG} eventId={EVENT} summary={undefined} onChange={onChange} />,
    );
    await user.click(screen.getByRole('button', { name: T.tracking.start }));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: item.item_id, stage: 'negotiating' }),
      ),
    );
  });
});

describe('izleme kaydı ayrıntısı (WEB-187)', () => {
  const item = pipelineItem(1, {
    created_by: { user_id: 'u1', display_name: 'Ayşe K.' },
    assignee: { user_id: 'u1', display_name: 'Ayşe K.' },
  });
  const timeline: { items: PipelineTimelineEntryDTO[] } = {
    items: [
      {
        entry_id: 'n1',
        type: 'note',
        kind: 'call',
        body: 'Kulüp başkanıyla görüşüldü.',
        occurred_on: '2026-12-20',
        actor: { user_id: 'u1', display_name: 'Ayşe K.' },
        system: false,
        can_delete: true,
        created_at: '2026-12-20T10:00:00Z',
      },
      {
        entry_id: 'a1',
        type: 'activity',
        kind: 'stage_changed',
        from_value: 'interested',
        to_value: 'contacted',
        actor: { user_id: 'u2', display_name: 'Mert D.' },
        system: false,
        can_delete: false,
        created_at: '2026-12-19T10:00:00Z',
      },
      {
        entry_id: 'a2',
        type: 'activity',
        kind: 'assigned',
        ref: { kind: 'user', id: 'u1' },
        actor: { user_id: 'u2', display_name: 'Mert D.' },
        system: false,
        can_delete: false,
        created_at: '2026-12-18T10:00:00Z',
      },
    ],
  };
  const assignees = [{ userId: 'u1', name: 'Ayşe Kaya' }];

  function renderDetail(etag = '"v1"') {
    return renderWithProviders(
      <ItemDetail
        orgId={ORG}
        item={item}
        etag={etag}
        timeline={timeline}
        assignees={assignees}
        canDelete
      />,
    );
  }

  it('zaman çizelgesi: not (tür, gün, metin, silme) ve geçmiş satırları', () => {
    renderDetail();
    const list = screen.getByRole('list', { name: T.timeline.title });
    const [note, stage, assigned] = within(list).getAllByRole('listitem');
    expect(within(note!).getByText(T.noteKinds.call)).toBeTruthy();
    expect(within(note!).getByText('Kulüp başkanıyla görüşüldü.')).toBeTruthy();
    expect(within(note!).getByText(/Görüşme günü: 20 Ara 2026/)).toBeTruthy();
    expect(within(note!).getByRole('button', { name: T.timeline.deleteNote })).toBeTruthy();
    expect(stage!.textContent).toContain('Mert D. aşamayı Talep iletildi yaptı.');
    expect(assigned!.textContent).toContain('Mert D. sorumluyu Ayşe Kaya yaptı.');
    expect(screen.getByRole('button', { name: T.delete.action })).toBeTruthy();
  });

  it('alanlar If-Match ile gider; 412 → "sen bakarken değişti" bandı ve yenile', async () => {
    const user = userEvent.setup();
    const sent = itemApi(item);
    renderDetail('"eski"');
    await user.type(screen.getByLabelText(T.fields.nextStep), 'Teklif gönder');
    await user.click(screen.getByRole('button', { name: T.fields.save }));
    const band = await screen.findByText(T.fields.stale);
    expect(sent[0]).toEqual(
      expect.objectContaining({ ifMatch: '"eski"', body: { next_step: 'Teklif gönder' } }),
    );
    await user.click(within(band.parentElement!).getByRole('button', { name: T.fields.reload }));
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('not ekleme: tür ve metin gider, Idempotency-Key taşır, sayfa yenilenir', async () => {
    const user = userEvent.setup();
    let body: unknown;
    let key: string | null = null;
    server.use(
      http.post(`*${ITEMS}/:id/notes`, async ({ request }) => {
        body = await request.json();
        key = request.headers.get('Idempotency-Key');
        return HttpResponse.json(timeline.items[0], { status: 201 });
      }),
    );
    renderDetail();
    expect(screen.getByText(T.notes.kvkk)).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: T.noteKinds.meeting }));
    await user.type(screen.getByLabelText(T.notes.body), 'Toplantı yapıldı');
    await user.click(screen.getByRole('button', { name: T.notes.add }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(body).toEqual({ kind: 'meeting', body: 'Toplantı yapıldı' });
    expect(key).toBeTruthy();
  });
});

describe('izleme kaydında Koro bağlantıları (WEB-188)', () => {
  const ORDER = '0192f0a4-5555-7000-8000-000000000001';
  const order = {
    order_id: ORDER,
    order_no: 'KR8F2K',
    status: 'paid',
    total_amount: 1500000,
    currency: 'TRY',
    placed_at: '2026-12-19T10:00:00Z',
  };
  const koroLines: PipelineTimelineEntryDTO[] = [
    {
      entry_id: 's1',
      type: 'activity',
      kind: 'order_placed',
      ref: { kind: 'order', id: ORDER },
      system: true,
      can_delete: false,
      created_at: '2026-12-19T10:00:00Z',
    },
    {
      entry_id: 's2',
      type: 'activity',
      kind: 'event_rescheduled',
      from_value: '2026-12-28T09:00:00Z',
      to_value: '2027-01-04T10:30:00Z',
      system: true,
      can_delete: false,
      created_at: '2026-12-18T10:00:00Z',
    },
    {
      entry_id: 's3',
      type: 'activity',
      kind: 'order_cancelled',
      to_value: 'expired',
      ref: { kind: 'order', id: ORDER },
      system: true,
      can_delete: false,
      created_at: '2026-12-17T10:00:00Z',
    },
    {
      entry_id: 's4',
      type: 'activity',
      kind: 'stage_changed',
      to_value: 'contacted',
      system: true,
      can_delete: false,
      created_at: '2026-12-16T10:00:00Z',
    },
  ];

  function renderWith(item: PipelineItemDTO) {
    return renderWithProviders(
      <ItemDetail
        orgId={ORG}
        item={item}
        etag='"v1"'
        timeline={{ items: koroLines }}
        assignees={[]}
        canDelete={false}
      />,
    );
  }

  it('yönetici: Siparişler bloğu (no, durum, tutar) ve ödenmiş siparişte "Anlaşıldı" önerisi If-Match ile', async () => {
    const user = userEvent.setup();
    const item = pipelineItem(1, { stage: 'negotiating', orders: [order] });
    const sent = itemApi(item);
    renderWith(item);
    const card = screen.getByRole('region', { name: T.orders.title });
    const link = within(card).getByRole('link', { name: 'Sipariş KR8F2K' });
    expect(link.getAttribute('href')).toBe(`/sirket/${ORG}/siparisler/${ORDER}`);
    expect(within(card).getByText(tr.purchases.orderStatuses.paid)).toBeTruthy();
    expect(card.textContent).toMatch(/15\.000,00/);
    await user.click(within(card).getByRole('button', { name: T.orders.markWon }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(sent[0]).toEqual(expect.objectContaining({ ifMatch: '"v1"', body: { stage: 'won' } }));
  });

  it('öneri yalnız açık kayıtta ve ödenmiş siparişte; işe alım rolünde (orders yok) blok yok', () => {
    const { unmount } = renderWith(pipelineItem(1, { stage: 'won', orders: [order] }));
    expect(screen.queryByRole('button', { name: T.orders.markWon })).toBeNull();
    unmount();
    const again = renderWith(
      pipelineItem(1, { orders: [{ ...order, status: 'awaiting_payment' }] }),
    );
    expect(screen.queryByRole('button', { name: T.orders.markWon })).toBeNull();
    again.unmount();
    renderWith(pipelineItem(1, { orders: [] }));
    expect(screen.getByText(T.orders.none)).toBeTruthy();
    expect(screen.queryByRole('button', { name: T.orders.markWon })).toBeNull();
  });

  it('zaman çizelgesi: Koro satırları etiketli, sipariş satırı yöneticide siparişe bağlanır, tarih değişikliği iki uçla', () => {
    renderWith(pipelineItem(1, { orders: [order] }));
    const list = screen.getByRole('list', { name: T.timeline.title });
    const [placed, moved, expired, erased] = within(list).getAllByRole('listitem');
    expect(within(placed!).getByText(T.timeline.koro)).toBeTruthy();
    expect(placed!.textContent).toContain(T.timeline.activity.order_placed);
    expect(within(placed!).getByRole('link', { name: 'Sipariş KR8F2K' })).toBeTruthy();
    expect(moved!.textContent).toMatch(
      /Etkinliğin tarihi değişti: 28 Ara 2026 12:00 → 4 Oca 2027 13:30\./,
    );
    expect(expired!.textContent).toContain(T.timeline.activity.order_expired);
    // Aktörsüz ama Koro'nun olmayan tür: silinmiş hesap.
    expect(within(erased!).queryByText(T.timeline.koro)).toBeNull();
    expect(erased!.textContent).toContain(`${T.timeline.formerMember} aşamayı`);
  });

  it('işe alım rolü: sipariş satırı bağlantısız, Siparişler bloğu yok', () => {
    renderWith(pipelineItem(1));
    expect(screen.queryByRole('region', { name: T.orders.title })).toBeNull();
    const list = screen.getByRole('list', { name: T.timeline.title });
    expect(within(list).queryByRole('link')).toBeNull();
  });
});

describe('izleme kaydında kulüple yazışma (WEB-189)', () => {
  const INQUIRY = '0192f0a4-6666-7000-8000-000000000001';
  const lines: PipelineTimelineEntryDTO[] = [
    {
      entry_id: 'i2',
      type: 'activity',
      kind: 'inquiry_answered',
      to_value: 'accepted',
      ref: { kind: 'inquiry', id: INQUIRY },
      system: true,
      can_delete: false,
      created_at: '2026-12-20T10:00:00Z',
    },
    {
      entry_id: 'i1',
      type: 'activity',
      kind: 'inquiry_sent',
      ref: { kind: 'inquiry', id: INQUIRY },
      actor: { user_id: 'u1', display_name: 'Ayşe K.' },
      system: false,
      can_delete: false,
      created_at: '2026-12-19T10:00:00Z',
    },
  ];
  const renderWith = (item: PipelineItemDTO, inquiries?: 'ready') =>
    renderWithProviders(
      <ItemDetail
        orgId={ORG}
        item={item}
        etag='"v1"'
        timeline={{ items: lines }}
        assignees={[]}
        canDelete={false}
        {...(inquiries ? { inquiries } : {})}
      />,
    );

  it('kapalıyken kart yok, satırlar bağlantısız', () => {
    renderWith(pipelineItem(1));
    expect(screen.queryByRole('region', { name: T.inquiry.title.club })).toBeNull();
    const list = screen.getByRole('list', { name: T.timeline.title });
    expect(within(list).getByText('Robotik Kulübü ilgilendiğini bildirdi.')).toBeTruthy();
    expect(
      within(list).getByText('Ayşe K. iş birliği talebi gönderdi: Robotik Kulübü.'),
    ).toBeTruthy();
    expect(within(list).queryByRole('link')).toBeNull();
  });

  it('açıkken "Kulübe yaz" ve talebe bağlantılar; yayında olmayan etkinlikte neden yazılamadığı', async () => {
    const asked: string[] = [];
    server.use(
      http.get(`*/api/v1/orgs/${ORG}/club-inquiries`, ({ request }) => {
        asked.push(new URL(request.url).search);
        return HttpResponse.json({ items: [] });
      }),
    );
    const item = pipelineItem(1);
    const view = renderWith(item, 'ready');
    const card = screen.getByRole('region', { name: T.inquiry.title.club });
    expect(
      await within(card).findByRole('button', { name: tr.clubInquiries.write.action.club }),
    ).toBeTruthy();
    // Talep kaydın kendi verisindedir: ayrıca okunmaz (WEB-203).
    expect(asked).toEqual([]);
    const list = screen.getByRole('list', { name: T.timeline.title });
    expect(
      within(list)
        .getAllByRole('link', { name: T.timeline.openInquiry })
        .map((a) => a.getAttribute('href')),
    ).toEqual(Array(2).fill(`/sirket/${ORG}/konusmalar/kulupler/${INQUIRY}`));
    view.unmount();

    renderWith(pipelineItem(1, { event: { ...item.event!, status: 'cancelled' } }), 'ready');
    expect(await screen.findByText(tr.clubInquiries.write.access.event)).toBeTruthy();
    expect(screen.queryByRole('button', { name: tr.clubInquiries.write.action.club })).toBeNull();
  });

  it('"Yanıt geldi" rozeti kayıtta ve panoda; yanıtsız ya da talepsiz kayıtta yok (WEB-203)', () => {
    const answered = { club_inquiry_id: INQUIRY, status: 'accepted', unread_count: 0 } as const;
    const chip = tr.clubInquiries.write.answered;
    const view = renderWith(pipelineItem(1, { inquiry: answered }), 'ready');
    const card = screen.getByRole('region', { name: T.inquiry.title.club });
    expect(within(card).getByText(chip)).toBeTruthy();
    expect(within(card).getByText(tr.clubInquiries.statuses.company.accepted)).toBeTruthy();
    view.unmount();

    renderWithProviders(
      <PipelineBoard
        orgId={ORG}
        today={TODAY}
        items={[
          pipelineItem(1, { inquiry: answered }),
          pipelineItem(2, { inquiry: { ...answered, status: 'seen' } }),
          pipelineItem(3, { inquiry: { ...answered, status: 'seen', unread_count: 1 } }),
          pipelineItem(4),
        ]}
      />,
    );
    expect(
      screen.getAllByText(chip).map((el) => el.closest('li')!.querySelector('h3')!.textContent),
    ).toEqual(['Etkinlik 3', 'Etkinlik 1']);
  });
});

describe('Excel’e aktar (WEB-188)', () => {
  const EXPORT = `/api/v1/orgs/${ORG}/pipeline/export`;

  /** jsdom'da `blob:` adresi yok: indirme bağlantısının adı ve tıklanması yakalanır. */
  function captureDownloads() {
    const names: string[] = [];
    const create = vi.fn(() => 'blob:koro-test');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    return { names, restore: () => click.mockRestore() };
  }

  it('süzgeçlerle ister, dosya adı sunucudan', async () => {
    const user = userEvent.setup();
    let url = '';
    server.use(
      http.get(`*${EXPORT}`, ({ request }) => {
        url = request.url;
        return new HttpResponse('\uFEFFEtkinlik;Aşama\r\n', {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="koro-izlenenler-2026-12-21.csv"',
          },
        });
      }),
    );
    const downloads = captureDownloads();
    renderWithProviders(
      <PipelineExport orgId={ORG} params={{ assignee: 'me', due: 'today', stage: ['won'] }} />,
    );
    await user.click(screen.getByRole('button', { name: T.export.action }));
    await waitFor(() => expect(downloads.names).toEqual(['koro-izlenenler-2026-12-21.csv']));
    expect(new URL(url).search).toBe('?assignee=me&due=today&stage=won');
    downloads.restore();
  });

  it('2000’i aşan süzgeç ve saatlik sınır: kibar ileti, dosya inmez', async () => {
    const user = userEvent.setup();
    const downloads = captureDownloads();
    server.use(problem('get', EXPORT, { code: 'pipeline.export_too_large', status: 422 }));
    const { unmount } = renderWithProviders(<PipelineExport orgId={ORG} params={{}} />);
    await user.click(screen.getByRole('button', { name: T.export.action }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      tr.errors.pipeline.export_too_large,
    );
    unmount();
    server.use(
      problem(
        'get',
        EXPORT,
        { code: 'rate_limited', status: 429 },
        { headers: { 'Retry-After': '600' } },
      ),
    );
    renderWithProviders(<PipelineExport orgId={ORG} params={{}} />);
    const button = screen.getByRole('button', { name: T.export.action });
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toBe(T.export.rateLimited);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(downloads.names).toEqual([]);
    expect(EXPORT_FALLBACK_NAME).toBe('koro-izlenenler.csv');
    downloads.restore();
  });
});
