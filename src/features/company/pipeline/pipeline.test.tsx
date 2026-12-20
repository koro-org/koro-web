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

describe('takip panosu (WEB-187)', () => {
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

describe('takvim yan panelinde Takip bloğu (WEB-187)', () => {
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

  it('"Takibe al" kaydı açar, düzenleyici gelir; aşama değişince takvime bildirilir', async () => {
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
      expect(onChange).toHaveBeenCalledWith({ itemId: item.item_id, stage: 'interested' }),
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
      expect(onChange).toHaveBeenLastCalledWith({ itemId: item.item_id, stage: 'contacted' }),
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
      expect(onChange).toHaveBeenCalledWith({ itemId: item.item_id, stage: 'negotiating' }),
    );
  });
});

describe('takip kartı ayrıntısı (WEB-187)', () => {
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
