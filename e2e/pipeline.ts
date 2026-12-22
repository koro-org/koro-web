import { http, HttpResponse } from 'msw';

import { dayKey } from '@/components/koro/dates';
import type {
  PipelineCalendarEntryDTO,
  PipelineItemDTO,
  PipelineOrderDTO,
  PipelineStageCountsDTO,
  PipelineTimelineEntryDTO,
} from '@/lib/api/generated/model';

import { inquiriesOpenIn, inquiryLink } from './inquiries';

/**
 * İzleme kayıtları taklidi (WEB-187; BE-286 `…/pipeline/items…`): durumlu, bellek içi. Yalnız sabit şirketin kayıtları;
 * kayıt ETag'i `updated_at`'tir (PATCH `If-Match` ister: yoksa 428, eskiyse 412). Başta tek kayıt var ("Yapay Zekâ
 * Paneli", Talep iletildi, sonraki adımı gecikmiş): pano ve kart ayrıntısı (rota envanterinde kayıt kimliği olarak
 * şirketin kimliği verilir, `e2e/routes.ts`) boş açılmasın. Takvimdeki etkinlikler "İzlemeye al" ile eklenir.
 *
 * WEB-188: takvim ucu (`…/pipeline/calendar`: pencere Türkiye günleri, izleme işareti kayıtlardan, `tracked`/`stage`
 * süzgeçleri; ilk etkinlikte "Paket var", ikincide "Sponsorsun"), CSV dışa aktarma (`…/pipeline/export`, sunucu
 * dosya adıyla) ve başlangıç kaydında ödenmiş sipariş + Koro'nun sipariş satırı.
 */
type Event = {
  event_id: string;
  slug: string;
  title: string;
  starts_at: string;
  ends_at: string;
  category?: string;
  format?: string;
  city?: string;
};
/** Sabit sipariş (başlangıç kaydına bağlı, ödenmiş): kartta Siparişler ve "Anlaşıldı" önerisi. */
export const PIPELINE_ORDER: PipelineOrderDTO = {
  order_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f02',
  order_no: 'KR8F2K',
  status: 'paid',
  total_amount: 1500000,
  currency: 'TRY',
  placed_at: '2026-11-25T09:00:00Z',
};
/** Başlangıç kaydının etkinliği. */
export const SEED_EVENT = {
  event_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f01',
  title: 'Yapay Zekâ Paneli',
};
/** Taklidin dışa aktarma dosyasının adı (Go `koro-izlenenler-YYYY-MM-DD.csv`). */
export const EXPORT_FILE_NAME = 'koro-izlenenler-2026-12-21.csv';
/** Yanıt olduğu gibi gitsin: `mock-api.ts` `sanitize` listeleri dört öğeye kısaltır. */
export const RAW_HEADER = 'x-e2e-raw';

const STAGES = ['interested', 'contacted', 'negotiating', 'won', 'lost'] as const;

/**
 * Bu oturumda pano doludur (WEB-201): her sütunda gerçekçi uzunlukta etkinlik ve kulüp adları; tek kelimelik kısa ad,
 * satıra sığmayan tek kelime ve etkinliksiz kayıt (`title` boş: kartın adı kulübün adıdır) dahil. Bu kayıtların
 * değişikliği saklanmaz: PATCH yeni hâlini döner, sonraki okuma başlangıçtaki panoyu verir.
 */
export const FULL_BOARD_SESSION_VALUE = 'e2e-dolu-pano';
const FULL_BOARD: readonly [
  stage: (typeof STAGES)[number],
  title: string | undefined,
  host: string,
  startsAt: string,
  assignee?: string,
  step?: [text: string, day: string],
][] = [
  [
    'interested',
    'Bahar Kariyer Zirvesi',
    'Kariyer Kulübü',
    '2027-03-10T07:00:00Z',
    'Deniz Y.',
    ['Stant ücretini sor', '2026-12-28'],
  ],
  [
    'interested',
    'Ürün Tasarımı Atölyesi',
    'Endüstri Ürünleri Tasarımı Topluluğu',
    '2027-01-16T10:00:00Z',
  ],
  ['interested', 'Güneş Arabası Tanıtım Günü', 'Enerji Kulübü', '2027-02-06T08:00:00Z', 'Selin A.'],
  ['interested', undefined, 'Münazara Topluluğu', '', 'Mert K.'],
  [
    'contacted',
    'Yapay Zekâ Paneli',
    'Veri Bilimi Topluluğu',
    '2027-01-14T14:00:00Z',
    'Deniz Y.',
    ['Kulüp başkanını ara', '2026-12-01'],
  ],
  [
    'contacted',
    'Üniversitelerarası Girişimcilik Kampı',
    'Girişimcilik ve Yenilikçilik Kulübü',
    '2027-01-22T07:00:00Z',
    'Mert K.',
    ['Yanıt gelmezse yeniden yaz', '2027-01-04'],
  ],
  [
    'negotiating',
    'Robot Yarışması Finali',
    'Robotik Kulübü',
    '2027-01-09T07:00:00Z',
    'Deniz Y.',
    ['Sponsorluk paketini kararlaştır', '2027-01-03'],
  ],
  [
    'negotiating',
    '24 Saat Kodlama Maratonu',
    'Yazılım Topluluğu',
    '2027-02-20T07:00:00Z',
    'Selin A.',
    ['Mentor listesini gönder', '2027-01-04'],
  ],
  ['negotiating', '#GeleceğinMühendisleriBuluşuyor', 'IEEE', '2027-03-02T10:00:00Z'],
  ['won', 'Hackathon', 'Kariyer Kulübü', '2026-12-29T11:00:00Z', 'Deniz Y.'],
  ['won', 'Veri Analizi Eğitimi', 'Veri Bilimi Topluluğu', '2026-12-16T10:00:00Z', 'Mert K.'],
  [
    'lost',
    'Yıl Sonu Tasarım Sergisi',
    'Endüstri Ürünleri Tasarımı Topluluğu',
    '2026-12-19T09:00:00Z',
    'Selin A.',
  ],
  ['lost', 'Enerji Verimliliği Semineri', 'Enerji Kulübü', '2026-12-10T11:00:00Z', 'Mert K.'],
];
type Me = { user_id: string; first_name: string; last_name: string };
type Host = { org_id: string; kind: 'club'; name: string; slug: string };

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
      ...SEED_EVENT,
      live: true,
      deleted: false,
      slug: 'yapay-zeka-paneli',
      status: 'published',
      starts_at: '2027-01-14T14:00:00Z',
      ends_at: '2027-01-14T17:00:00Z',
      category: 'technology',
      format: 'in_person',
      city: 'İstanbul',
    },
    orders: [PIPELINE_ORDER],
    last_activity_at: tick(),
    created_at: '2026-11-20T09:00:00Z',
    updated_at: '2026-11-20T09:00:00Z',
  };
  items.set(seed.item_id, seed);
  activity(seed.item_id, 'created', undefined, 'interested');
  activity(seed.item_id, 'stage_changed', 'interested', 'contacted');
  timelines.set(seed.item_id, [
    {
      entry_id: newId('0b8f7a52'),
      type: 'activity',
      kind: 'order_placed',
      ref: { kind: 'order', id: PIPELINE_ORDER.order_id },
      system: true,
      can_delete: false,
      created_at: tick(),
    },
    ...(timelines.get(seed.item_id) ?? []),
  ]);

  const fullBoard = FULL_BOARD.map(
    ([stage, title, hostName, startsAt, assignee, step]): PipelineItemDTO => ({
      ...seed,
      item_id: newId('0b8f7a53'),
      stage,
      host: { ...host, name: hostName },
      event: title ? { ...seed.event!, title, starts_at: startsAt } : undefined,
      assignee: assignee ? { user_id: newId('0b8f7a54'), display_name: assignee } : undefined,
      next_step: step?.[0],
      next_step_on: step?.[1],
      overdue: step?.[1] === seed.next_step_on,
      orders: [],
    }),
  );

  const etag = (item: PipelineItemDTO) => `"${item.updated_at}"`;
  /** Kaydın talebi (WEB-203): Go yalnız yazışma açıkken verir; oturum değerini yalnız sunucunun istekleri taşır. */
  const linked = (item: PipelineItemDTO, request: Request): PipelineItemDTO => {
    const inquiry = inquiriesOpenIn(request) ? inquiryLink.of(item.event?.event_id) : undefined;
    return inquiry ? { ...item, inquiry } : item;
  };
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

  const calendarEntry = (event: Event, index: number): PipelineCalendarEntryDTO => {
    const item = [...items.values()].find((i) => i.event?.event_id === event.event_id);
    return {
      event: {
        event_id: event.event_id,
        slug: event.slug,
        title: event.title,
        status: 'published',
        starts_at: event.starts_at,
        ends_at: event.ends_at,
        category: event.category ?? 'career',
        format: event.format ?? 'in_person',
        ...(event.city ? { city: event.city } : {}),
      },
      host,
      ...(item
        ? {
            tracking: {
              item_id: item.item_id,
              stage: item.stage,
              overdue: item.overdue,
              ...(item.assignee ? { assignee: item.assignee } : {}),
              ...(item.next_step_on ? { next_step_on: item.next_step_on } : {}),
            },
          }
        : {}),
      sponsored: index === 1,
      has_open_offerings: index === 0,
    };
  };

  return [
    http.get(`*/api/v1/orgs/${companyId}/pipeline/calendar`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const from = query.get('from') ?? '';
      const to = query.get('to') ?? '';
      const stages = query.getAll('stage');
      const tracked = query.get('tracked') === 'true' || stages.length > 0;
      const entries = events
        .map(calendarEntry)
        .filter((entry) => {
          const day = dayKey(entry.event.starts_at, 'Europe/Istanbul');
          return (
            (!from || day >= from) &&
            (!to || day <= to) &&
            (!tracked || entry.tracking) &&
            (stages.length === 0 || stages.includes(entry.tracking?.stage ?? ''))
          );
        })
        .sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at));
      return HttpResponse.json({ from, to, truncated: false, items: entries });
    }),
    http.get(`*/api/v1/orgs/${companyId}/pipeline/export`, () => {
      const rows = [...items.values()].map((i) => `${i.event?.title ?? i.host.name};${i.stage}`);
      return new HttpResponse(`\uFEFFEtkinlik;Aşama\r\n${rows.join('\r\n')}\r\n`, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${EXPORT_FILE_NAME}"`,
          'Cache-Control': 'no-store',
        },
      });
    }),
    http.get(base, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const stages = query.getAll('stage');
      const eventId = query.get('event_id');
      const assignee = query.get('assignee');
      const full = request.headers.get('cookie')?.includes(`=${FULL_BOARD_SESSION_VALUE}`);
      const scoped = (full ? fullBoard : [...items.values()]).filter(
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
      return HttpResponse.json(
        {
          items: list.map((i) => linked(i, request)),
          ...(query.get('counts') === 'true' ? { counts_by_stage: counts } : {}),
        },
        full ? { headers: { [RAW_HEADER]: '1' } } : undefined,
      );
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
    http.get(`${base}/:id`, ({ params, request }) => {
      const item = items.get(String(params.id)) ?? fullBoard.find((i) => i.item_id === params.id);
      return item ? json(linked(item, request)) : notFound();
    }),
    http.patch(`${base}/:id`, async ({ params, request }) => {
      const full = fullBoard.find((i) => i.item_id === params.id);
      const item = items.get(String(params.id)) ?? full;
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
      if (!full) items.set(next.item_id, next);
      return json(next);
    }),
    http.delete(`${base}/:id`, ({ params }) => {
      items.delete(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
