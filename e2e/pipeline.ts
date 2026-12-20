import { http, HttpResponse } from 'msw';

import type {
  PipelineItemDTO,
  PipelineStageCountsDTO,
  PipelineTimelineEntryDTO,
} from '@/lib/api/generated/model';

/**
 * Takip kayıtları taklidi (WEB-187; BE-286 `…/pipeline/items…`): durumlu, bellek içi. Yalnız sabit şirketin kayıtları;
 * kayıt ETag'i `updated_at`'tir (PATCH `If-Match` ister: yoksa 428, eskiyse 412). Başta tek kayıt var ("Yapay Zekâ
 * Paneli", Talep iletildi, sonraki adımı gecikmiş): pano ve kart ayrıntısı (rota envanterinde kayıt kimliği olarak
 * şirketin kimliği verilir, `e2e/routes.ts`) boş açılmasın. Takvimdeki etkinlikler "Takibe al" ile eklenir.
 */
type Event = { event_id: string; slug: string; title: string; starts_at: string; ends_at: string };
type Me = { user_id: string; first_name: string; last_name: string };
type Host = { org_id: string; kind: 'club'; name: string; slug: string };

const STAGES = ['interested', 'contacted', 'negotiating', 'won', 'lost'] as const;

export function pipelineHandlers({
  companyId,
  me,
  host,
  events,
}: {
  companyId: string;
  me: Me;
  host: Host;
  events: readonly Event[];
}) {
  const items = new Map<string, PipelineItemDTO>();
  const timelines = new Map<string, PipelineTimelineEntryDTO[]>();
  const person = { user_id: me.user_id, display_name: `${me.first_name} ${me.last_name[0]}.` };
  const base = `*/api/v1/orgs/${companyId}/pipeline/items`;
  let clock = Date.parse('2026-12-01T09:00:00Z');
  const tick = () => new Date((clock += 60_000)).toISOString();
  let seq = 0;
  const newId = (prefix: string) => `${prefix}-0000-7000-8000-${String(++seq).padStart(12, '0')}`;

  const activity = (itemId: string, kind: string, from?: string, to?: string) => {
    const entry: PipelineTimelineEntryDTO = {
      entry_id: newId('0b8f7a52'),
      type: 'activity',
      kind,
      ...(from !== undefined ? { from_value: from } : {}),
      ...(to !== undefined ? { to_value: to } : {}),
      actor: person,
      system: false,
      can_delete: false,
      created_at: tick(),
    };
    timelines.set(itemId, [entry, ...(timelines.get(itemId) ?? [])]);
  };

  const seed: PipelineItemDTO = {
    item_id: companyId,
    stage: 'contacted',
    overdue: true,
    next_step: 'Kulüp başkanını ara',
    next_step_on: '2026-12-01',
    assignee: person,
    created_by: person,
    host,
    event: {
      event_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f01',
      live: true,
      deleted: false,
      slug: 'yapay-zeka-paneli',
      title: 'Yapay Zekâ Paneli',
      status: 'published',
      starts_at: '2027-01-14T14:00:00Z',
      ends_at: '2027-01-14T17:00:00Z',
      category: 'technology',
      format: 'in_person',
      city: 'İstanbul',
    },
    last_activity_at: tick(),
    created_at: '2026-11-20T09:00:00Z',
    updated_at: '2026-11-20T09:00:00Z',
  };
  items.set(seed.item_id, seed);
  activity(seed.item_id, 'created', undefined, 'interested');
  activity(seed.item_id, 'stage_changed', 'interested', 'contacted');

  const etag = (item: PipelineItemDTO) => `"${item.updated_at}"`;
  const json = (item: PipelineItemDTO, status = 200) =>
    HttpResponse.json(item, { status, headers: { ETag: etag(item) } });
  const notFound = () =>
    HttpResponse.json(
      { type: 'about:blank', title: 'not found', status: 404, code: 'not_found' },
      { status: 404, headers: { 'content-type': 'application/problem+json' } },
    );
  const problem = (status: number, code: string) =>
    HttpResponse.json(
      { type: `urn:koro:problem:${code}`, title: code, status, code },
      { status, headers: { 'content-type': 'application/problem+json' } },
    );

  return [
    http.get(base, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const stages = query.getAll('stage');
      const eventId = query.get('event_id');
      const assignee = query.get('assignee');
      const scoped = [...items.values()].filter(
        (i) =>
          (!eventId || i.event?.event_id === eventId) &&
          (assignee !== 'me' || i.assignee?.user_id === me.user_id) &&
          (assignee !== 'none' || !i.assignee) &&
          (query.get('due') !== 'overdue' || i.overdue),
      );
      const counts = Object.fromEntries(
        STAGES.map((s) => [s, scoped.filter((i) => i.stage === s).length]),
      ) as unknown as PipelineStageCountsDTO;
      const list = scoped
        .filter((i) => stages.length === 0 || stages.includes(i.stage))
        .sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at));
      return HttpResponse.json({
        items: list,
        ...(query.get('counts') === 'true' ? { counts_by_stage: counts } : {}),
      });
    }),
    http.post(base, async ({ request }) => {
      const body = (await request.json()) as { event_id?: string };
      const event = events.find((e) => e.event_id === body.event_id);
      if (!event) return notFound();
      if ([...items.values()].some((i) => i.event?.event_id === event.event_id)) {
        return problem(409, 'pipeline.item_exists');
      }
      const now = tick();
      const item: PipelineItemDTO = {
        item_id: newId('0b8f7a52'),
        stage: 'interested',
        overdue: false,
        assignee: person,
        created_by: person,
        host,
        event: { ...event, live: true, deleted: false, status: 'published' },
        last_activity_at: now,
        created_at: now,
        updated_at: now,
      };
      items.set(item.item_id, item);
      activity(item.item_id, 'created', undefined, 'interested');
      return json(item, 201);
    }),
    http.get(`${base}/:id/timeline`, ({ params }) =>
      items.has(String(params.id))
        ? HttpResponse.json({ items: timelines.get(String(params.id)) ?? [] })
        : notFound(),
    ),
    http.post(`${base}/:id/notes`, async ({ params, request }) => {
      const id = String(params.id);
      if (!items.has(id)) return notFound();
      const body = (await request.json()) as { kind: string; body: string; occurred_on?: string };
      const entry: PipelineTimelineEntryDTO = {
        entry_id: newId('0b8f7a52'),
        type: 'note',
        kind: body.kind,
        body: body.body,
        ...(body.occurred_on ? { occurred_on: body.occurred_on } : {}),
        actor: person,
        system: false,
        can_delete: true,
        created_at: tick(),
      };
      timelines.set(id, [entry, ...(timelines.get(id) ?? [])]);
      return HttpResponse.json(entry, { status: 201 });
    }),
    http.delete(`${base}/:id/notes/:note`, ({ params }) => {
      const id = String(params.id);
      timelines.set(
        id,
        (timelines.get(id) ?? []).filter((e) => e.entry_id !== String(params.note)),
      );
      activity(id, 'note_deleted');
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${base}/:id`, ({ params }) => {
      const item = items.get(String(params.id));
      return item ? json(item) : notFound();
    }),
    http.patch(`${base}/:id`, async ({ params, request }) => {
      const item = items.get(String(params.id));
      if (!item) return notFound();
      const match = request.headers.get('if-match');
      if (!match) return problem(428, 'precondition_required');
      if (match !== etag(item)) return problem(412, 'precondition_failed');
      const body = (await request.json()) as Record<string, string>;
      const now = tick();
      const next: PipelineItemDTO = { ...item, updated_at: now, last_activity_at: now };
      if (body.stage && body.stage !== item.stage) {
        next.stage = body.stage as PipelineItemDTO['stage'];
        activity(item.item_id, 'stage_changed', item.stage, body.stage);
        if (body.stage === 'won' || body.stage === 'lost') next.closed_at = now;
        else delete next.closed_at;
      }
      if (body.next_step !== undefined) {
        if (body.next_step) next.next_step = body.next_step;
        else delete next.next_step;
      }
      if (body.next_step_on !== undefined) {
        activity(item.item_id, 'next_step_set', item.next_step_on ?? '', body.next_step_on);
        if (body.next_step_on) next.next_step_on = body.next_step_on;
        else delete next.next_step_on;
        next.overdue = false;
      }
      if (body.assignee_user_id !== undefined) {
        if (body.assignee_user_id) next.assignee = person;
        else delete next.assignee;
      }
      items.set(next.item_id, next);
      return json(next);
    }),
    http.delete(`${base}/:id`, ({ params }) => {
      items.delete(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
