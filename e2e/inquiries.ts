import { http, HttpResponse } from 'msw';

import type {
  ClubInquiryDTO,
  ClubInquiryMessageDTO,
  ClubInquiryOrgDTO,
  CreateClubInquiryBody,
  RespondClubInquiryBody,
} from '@/lib/api/generated/model';

/**
 * Kurumlar arası iş birliği talepleri taklidi (WEB-189; BE-289 `…/club-inquiries…`, `…/received-inquiries…`): durumlu,
 * bellek içi; şirket ve kulüp aynı talebi kendi yolundan görür. Yazışma varsayılan **kapalı** (`club-inquiry-status`),
 * yalnız `INQUIRIES_SESSION_VALUE` oturumunda açıktır: öteki testler ekranları kapalı hâliyle görür. (Açık/kapalı yalnız
 * sunucuda okunur; tarayıcının istekleri oturum değeri taşımadığı için burada denetlenmez.)
 *
 * Başlangıç talepleri, rota envanterinin kayıt kimlikleriyle (kurumun kimliği, `e2e/routes.ts`): şirketin kabul edilmiş
 * talebi, kulübe ve üniversiteye başka şirketten gelen yanıt bekleyen talepler.
 */
export const INQUIRIES_SESSION_VALUE = 'e2e-yazisma';
/** Taklidi başlangıç hâline döndüren yol (gerçek API'de yok). */
export const INQUIRIES_RESET_PATH = '/api/v1/e2e/inquiries/reset';

export const SENDER_COMPANY = 'Deneme Lojistik A.Ş.';
export const RECEIVED_SUBJECT = 'Kariyer gününde stant açmak istiyoruz';
export const ACCEPTED_SUBJECT = 'Panel için konuşmacı önerimiz var';
export const RECEIVED_EVENT_TITLE = 'Bahar Kariyer Günü';

type Row = Omit<ClubInquiryDTO, 'can_send' | 'remaining_unanswered' | 'unread_count'> & {
  messages: ClubInquiryMessageDTO[];
  unread: Record<'company' | 'host', number>;
};
type Side = 'company' | 'host';
type Event = { event_id: string; title: string };

const LIMIT = 3;
const problem = (status: number, code: string) =>
  HttpResponse.json(
    { type: `urn:koro:problem:${code}`, title: code, status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

export function inquiryHandlers({
  company,
  club,
  university,
  events,
  acceptedEvent,
}: {
  company: ClubInquiryOrgDTO;
  club: ClubInquiryOrgDTO;
  university: ClubInquiryOrgDTO;
  /** Kulübün etkinlikleri (talep etkinlikle açılınca karşı taraf düzenleyendir). */
  events: readonly Event[];
  acceptedEvent: Event;
}) {
  const sender: ClubInquiryOrgDTO = {
    org_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f10',
    kind: 'company',
    name: SENDER_COMPANY,
    slug: 'deneme-lojistik',
  };
  let rows = new Map<string, Row>();
  let clock = 0;
  let seq = 0;
  const tick = () => new Date((clock += 60_000)).toISOString();
  const newId = () => `0b8f7a52-0000-7000-9000-${String(++seq).padStart(12, '0')}`;
  const message = (side: Side, text: string): ClubInquiryMessageDTO => ({
    message_id: newId(),
    sender_side: side,
    text,
    created_at: tick(),
  });

  const reset = () => {
    clock = Date.parse('2026-12-15T09:00:00Z');
    const row = (
      id: string,
      from: ClubInquiryOrgDTO,
      host: ClubInquiryOrgDTO,
      fields: Pick<Row, 'topic' | 'subject' | 'status' | 'messages'> & Partial<Row>,
    ): [string, Row] => [
      id,
      {
        club_inquiry_id: id,
        company: from,
        host,
        created_at: fields.messages[0]!.created_at,
        last_activity_at: fields.messages.at(-1)!.created_at,
        expires_at: '2027-01-14T09:00:00Z',
        unread: { company: 0, host: 1 },
        ...fields,
      },
    ];
    rows = new Map([
      row(company.org_id, company, club, {
        topic: 'speaker',
        subject: ACCEPTED_SUBJECT,
        status: 'accepted',
        event: acceptedEvent,
        messages: [
          message(
            'company',
            'Merhaba, panelinize yapay zekâ ekibimizden bir konuşmacı önerebiliriz.',
          ),
          message('host', 'Çok seviniriz. Konu başlıklarını konuşalım mı?'),
        ],
        responded_at: '2026-12-15T10:00:00Z',
        unread: { company: 1, host: 0 },
      }),
      row(club.org_id, sender, club, {
        topic: 'booth',
        subject: RECEIVED_SUBJECT,
        status: 'sent',
        event: { ...events[0]!, title: RECEIVED_EVENT_TITLE },
        messages: [
          message(
            'company',
            'Merhaba, etkinliğinizde stant açmak ve staj ilanlarımızı tanıtmak istiyoruz.',
          ),
        ],
      }),
      row(university.org_id, sender, university, {
        topic: 'collaboration',
        subject: 'Kampüste birlikte bir proje yürütelim',
        status: 'sent',
        messages: [
          message('company', 'Merhaba, bahar döneminde ortak bir proje için görüşmek isteriz.'),
        ],
      }),
    ]);
  };
  reset();

  /** Yanıt gelene kadar kalan mesaj: karşı tarafın son yazdığından sonra şirketin mesajları sayılır. */
  const remaining = (row: Row) => {
    const last = row.messages.findLastIndex((m) => m.sender_side === 'host');
    return Math.max(LIMIT - (row.messages.length - last - 1), 0);
  };
  const waiting = (row: Row) => row.status === 'sent' || row.status === 'seen';
  const open = (row: Row) => waiting(row) || row.status === 'accepted';
  const view = ({ messages: _, unread, ...row }: Row, side: Side): ClubInquiryDTO => {
    const full = rows.get(row.club_inquiry_id)!;
    return {
      ...row,
      unread_count: unread[side],
      can_send: side === 'company' ? open(full) && remaining(full) > 0 : full.status === 'accepted',
      ...(side === 'company' ? { remaining_unanswered: remaining(full) } : {}),
    };
  };
  /** Yoldaki kurumun talebi (başka kurumunki yok sayılır, Go gibi 404). */
  const own = (side: Side, orgId: unknown, id: unknown) => {
    const row = rows.get(String(id));
    return row && row[side].org_id === String(orgId) ? row : undefined;
  };
  const list = (side: Side, orgId: unknown, keep: (row: Row) => boolean = () => true) =>
    [...rows.values()]
      .filter((row) => row[side].org_id === String(orgId) && keep(row))
      .sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at))
      .map((row) => view(row, side));
  const append = (row: Row, side: Side, text: string) => {
    const added = message(side, text);
    row.messages.push(added);
    row.last_activity_at = added.created_at;
    row.unread[side === 'company' ? 'host' : 'company'] += 1;
    return added;
  };

  const thread = (side: Side, orgId: unknown, id: unknown) => {
    const row = own(side, orgId, id);
    if (!row) return problem(404, 'not_found');
    row.unread[side] = 0;
    if (side === 'host' && row.status === 'sent') row.status = 'seen';
    return HttpResponse.json({ inquiry: view(row, side), messages: [...row.messages].reverse() });
  };
  const send = async (side: Side, orgId: unknown, id: unknown, request: Request) => {
    const row = own(side, orgId, id);
    if (!row) return problem(404, 'not_found');
    if (!open(row)) return problem(409, 'messaging.conversation_closed');
    if (side === 'host' && waiting(row)) return problem(409, 'messaging.invalid_state');
    if (side === 'company' && remaining(row) === 0) {
      return problem(409, 'messaging.inquiry_awaiting_reply');
    }
    const { text } = (await request.json()) as { text: string };
    return HttpResponse.json(append(row, side, text), { status: 201 });
  };

  const base = '*/api/v1/orgs/:orgId';
  return [
    http.post(`*${INQUIRIES_RESET_PATH}`, () => {
      reset();
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${base}/club-inquiry-status`, ({ request }) =>
      HttpResponse.json({
        enabled: request.headers.get('cookie')?.includes(`=${INQUIRIES_SESSION_VALUE}`) ?? false,
      }),
    ),
    http.get(`${base}/club-inquiries`, ({ params, request }) => {
      const query = new URL(request.url).searchParams;
      const eventId = query.get('event_id');
      const hostId = query.get('host_org_id');
      return HttpResponse.json({
        items: list(
          'company',
          params.orgId,
          (row) =>
            (!eventId || row.event?.event_id === eventId) &&
            (!hostId || row.host.org_id === hostId),
        ),
      });
    }),
    http.post(`${base}/club-inquiries`, async ({ params, request }) => {
      if (!request.headers.get('idempotency-key')) return problem(400, 'idempotency.key_required');
      const body = (await request.json()) as CreateClubInquiryBody;
      const event = events.find((e) => e.event_id === body.event_id);
      const duplicate = [...rows.values()].some(
        (row) =>
          row.company.org_id === params.orgId &&
          row.event?.event_id === event?.event_id &&
          open(row),
      );
      if (duplicate) return problem(409, 'messaging.inquiry_open');
      const first = message('company', body.message);
      const row: Row = {
        club_inquiry_id: newId(),
        company,
        host: club,
        ...(event ? { event: { event_id: event.event_id, title: event.title } } : {}),
        topic: body.topic,
        subject: body.subject,
        status: 'sent',
        created_at: first.created_at,
        last_activity_at: first.created_at,
        expires_at: '2027-01-20T09:00:00Z',
        messages: [first],
        unread: { company: 0, host: 1 },
      };
      rows.set(row.club_inquiry_id, row);
      return HttpResponse.json(view(row, 'company'), { status: 201 });
    }),
    http.get(`${base}/club-inquiries/:id`, ({ params }) =>
      thread('company', params.orgId, params.id),
    ),
    http.post(`${base}/club-inquiries/:id/messages`, ({ params, request }) =>
      send('company', params.orgId, params.id, request),
    ),
    http.post(`${base}/club-inquiries/:id/withdraw`, ({ params }) => {
      const row = own('company', params.orgId, params.id);
      if (!row) return problem(404, 'not_found');
      if (!waiting(row)) return problem(409, 'messaging.invalid_state');
      row.status = 'withdrawn';
      row.last_activity_at = tick();
      return HttpResponse.json(view(row, 'company'));
    }),
    http.get(`${base}/received-inquiries`, ({ params }) =>
      HttpResponse.json({ items: list('host', params.orgId) }),
    ),
    http.get(`${base}/received-inquiries/:id`, ({ params }) =>
      thread('host', params.orgId, params.id),
    ),
    http.post(`${base}/received-inquiries/:id/messages`, ({ params, request }) =>
      send('host', params.orgId, params.id, request),
    ),
    http.post(`${base}/received-inquiries/:id/respond`, async ({ params, request }) => {
      const row = own('host', params.orgId, params.id);
      if (!row) return problem(404, 'not_found');
      if (!waiting(row)) return problem(409, 'messaging.invalid_state');
      const body = (await request.json()) as RespondClubInquiryBody;
      row.status = body.decision;
      row.responded_at = tick();
      row.last_activity_at = row.responded_at;
      if (body.message) append(row, 'host', body.message);
      return HttpResponse.json(view(row, 'host'));
    }),
  ];
}
