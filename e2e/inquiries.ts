import { http, HttpResponse } from 'msw';

import type {
  AdminReportDTO,
  ClubInquiryBlockDTO,
  ClubInquiryDTO,
  ClubInquiryMessageDTO,
  ClubInquiryOrgDTO,
  CreateClubInquiryBody,
  PipelineInquiryDTO,
  ReportedInquiryDTO,
  RespondClubInquiryBody,
} from '@/lib/api/generated/model';

/**
 * Kurumlar arası iş birliği talepleri taklidi (WEB-189; BE-289 `…/club-inquiries…`, `…/received-inquiries…`): durumlu,
 * bellek içi; şirket ve kulüp aynı talebi kendi yolundan görür. Yazışma varsayılan **kapalı** (`club-inquiry-status`),
 * yalnız `INQUIRIES_SESSION_VALUE` oturumunda açıktır: öteki testler ekranları kapalı hâliyle görür. (Açık/kapalı yalnız
 * sunucuda okunur; tarayıcının istekleri oturum değeri taşımadığı için burada denetlenmez.)
 *
 * Başlangıç talepleri, rota envanterinin kayıt kimlikleriyle (kurumun kimliği, `e2e/routes.ts`): şirketin kabul edilmiş
 * talebi, kulübe ve üniversiteye başka şirketten gelen yanıt bekleyen talepler. WEB-203 (BE-292): bitirme, şikâyet,
 * talep almayı kapatma (başta kulübün kapattığı bir şirket), menü sayısı, süzgeç ve yönetimin gördüğü şikâyet kopyası.
 */
export const INQUIRIES_SESSION_VALUE = 'e2e-yazisma';
/** Yazışma açık, ama oturumda iki adımlı doğrulama eksik (WEB-210; BE-304 `mfa_required`): öteki okumalar 403. */
export const INQUIRIES_MFA_SESSION_VALUE = 'e2e-yazisma-mfa';
/** Taklidi başlangıç hâline döndüren yol (gerçek API'de yok). */
export const INQUIRIES_RESET_PATH = '/api/v1/e2e/inquiries/reset';

export const SENDER_COMPANY = 'Deneme Lojistik A.Ş.';
export const RECEIVED_SUBJECT = 'Kariyer gününde stant açmak istiyoruz';
export const ACCEPTED_SUBJECT = 'Panel için konuşmacı önerimiz var';
export const RECEIVED_EVENT_TITLE = 'Bahar Kariyer Günü';
/** Kulübün başta talep almadığı şirket. */
export const BLOCKED_COMPANY = 'Örnek Tanıtım Ajansı';
/** Yönetimin talep şikâyeti (`target_type=club_inquiry_message`). */
export const INQUIRY_REPORT_ID = '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f20';
export const INQUIRY_REPORT: AdminReportDTO = {
  report_id: INQUIRY_REPORT_ID,
  reason: 'spam',
  status: 'open',
  reporter_user_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f21',
  target_type: 'club_inquiry_message',
  target_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f22',
  created_at: '2026-12-20T09:00:00Z',
  updated_at: '2026-12-20T09:00:00Z',
};

/** Takip kaydının taşıdığı talep (`PipelineItemDTO.inquiry`): taklit kurulunca etkinliğin talebini okur. */
export const inquiryLink: { of: (eventId?: string) => PipelineInquiryDTO | undefined } = {
  of: () => undefined,
};
export const inquiriesOpenIn = (request: Request) =>
  request.headers.get('cookie')?.includes(`=${INQUIRIES_SESSION_VALUE}`) ?? false;
export const inquiriesNeedMfa = (request: Request) =>
  request.headers.get('cookie')?.includes(`=${INQUIRIES_MFA_SESSION_VALUE}`) ?? false;

/** Durum ucu iki adımlı doğrulama istemez (BE-304): 403 veren genel taklitten önce kurulur. */
export const inquiryStatusHandler = http.get(
  '*/api/v1/orgs/:orgId/club-inquiry-status',
  ({ request }) =>
    HttpResponse.json({
      // `INQUIRIES_MFA_SESSION_VALUE` aynı önekle başlar: ikisinde de açık.
      enabled: inquiriesOpenIn(request),
      ...(inquiriesNeedMfa(request) ? { mfa_required: true } : {}),
    }),
);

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
  /** `kurum/şirket` → engel. */
  let blocks = new Map<string, ClubInquiryBlockDTO>();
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
    seq = 0;
    const agency: ClubInquiryOrgDTO = {
      org_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f11',
      kind: 'company',
      name: BLOCKED_COMPANY,
      slug: 'ornek-tanitim-ajansi',
    };
    blocks = new Map([
      [`${club.org_id}/${agency.org_id}`, { company: agency, created_at: '2026-12-02T09:00:00Z' }],
    ]);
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
  const open = (row: Row) => waiting(row) || (row.status === 'accepted' && !row.ended_at);
  const blocked = (row: Row) => blocks.has(`${row.host.org_id}/${row.company.org_id}`);
  const view = ({ messages: _, unread, ...row }: Row, side: Side): ClubInquiryDTO => {
    const full = rows.get(row.club_inquiry_id)!;
    return {
      ...row,
      unread_count: unread[side],
      can_send: open(full) && (side === 'company' ? remaining(full) > 0 : !waiting(full)),
      ...(side === 'company'
        ? { remaining_unanswered: remaining(full) }
        : { company_blocked: blocked(full) }),
    };
  };
  /** Yoldaki kurumun talebi (başka kurumunki yok sayılır, Go gibi 404). */
  const own = (side: Side, orgId: unknown, id: unknown) => {
    const row = rows.get(String(id));
    return row && row[side].org_id === String(orgId) ? row : undefined;
  };
  const inGroup = (row: Row, group: string | null) =>
    !group || (group === 'waiting' ? waiting(row) : (group === 'open') === open(row));
  const list = (
    side: Side,
    orgId: unknown,
    request: Request,
    keep: (row: Row) => boolean = () => true,
  ) =>
    [...rows.values()]
      .filter(
        (row) =>
          row[side].org_id === String(orgId) &&
          inGroup(row, new URL(request.url).searchParams.get('status_group')) &&
          keep(row),
      )
      .sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at))
      .map((row) => view(row, side));
  const append = (row: Row, side: Side, text: string) => {
    const added = message(side, text);
    row.messages.push(added);
    row.last_activity_at = added.created_at;
    row.unread[side === 'company' ? 'host' : 'company'] += 1;
    return added;
  };

  const end = (row: Row, side: Side) => {
    if (row.ended_at) return;
    row.ended_at = tick();
    row.ended_by = side;
    row.last_activity_at = row.ended_at;
  };
  const endBy = (side: Side, orgId: unknown, id: unknown) => {
    const row = own(side, orgId, id);
    if (!row) return problem(404, 'not_found');
    if (row.status !== 'accepted') return problem(409, 'messaging.invalid_state');
    end(row, side);
    return HttpResponse.json(view(row, side));
  };
  const report = async (side: Side, orgId: unknown, id: unknown, request: Request) => {
    const row = own(side, orgId, id);
    if (!row) return problem(404, 'not_found');
    const { message_id } = (await request.json()) as { message_id?: string };
    const theirs = row.messages.filter((m) => m.sender_side !== side);
    const target = message_id ? theirs.find((m) => m.message_id === message_id) : theirs.at(-1);
    if (!target) return problem(422, 'validation_failed');
    return HttpResponse.json(
      { report_id: newId(), status: 'open', created_at: tick() },
      { status: 201 },
    );
  };
  inquiryLink.of = (eventId) => {
    const row = [...rows.values()].find(
      (r) => r.company.org_id === company.org_id && r.event?.event_id === eventId,
    );
    return (
      row && {
        club_inquiry_id: row.club_inquiry_id,
        status: row.status,
        unread_count: row.unread.company,
        ...(row.responded_at ? { responded_at: row.responded_at } : {}),
        ...(row.ended_at ? { ended_at: row.ended_at } : {}),
      }
    );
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
    http.get(`${base}/club-inquiries`, ({ params, request }) => {
      const query = new URL(request.url).searchParams;
      const eventId = query.get('event_id');
      const hostId = query.get('host_org_id');
      return HttpResponse.json({
        items: list(
          'company',
          params.orgId,
          request,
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
      if (blocks.has(`${club.org_id}/${company.org_id}`)) {
        return problem(409, 'messaging.inquiry_not_taken');
      }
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
    http.get(`${base}/received-inquiries`, ({ params, request }) =>
      HttpResponse.json({ items: list('host', params.orgId, request) }),
    ),
    http.post(`${base}/club-inquiries/:id/end`, ({ params }) =>
      endBy('company', params.orgId, params.id),
    ),
    http.post(`${base}/received-inquiries/:id/end`, ({ params }) =>
      endBy('host', params.orgId, params.id),
    ),
    http.post(`${base}/club-inquiries/:id/report`, ({ params, request }) =>
      report('company', params.orgId, params.id, request),
    ),
    http.post(`${base}/received-inquiries/:id/report`, ({ params, request }) =>
      report('host', params.orgId, params.id, request),
    ),
    http.get(`${base}/club-inquiry-counts`, ({ params }) => {
      const mine = [...rows.values()].flatMap((row) => {
        const side = (['company', 'host'] as const).find((s) => row[s].org_id === params.orgId);
        return side ? [{ unread: row.unread[side] > 0, waiting: waiting(row), side }] : [];
      });
      return HttpResponse.json({
        unread_count: mine.filter((m) => m.unread).length,
        waiting_count: mine.filter((m) => m.waiting).length,
        attention_count: mine.filter((m) => m.unread || (m.side === 'host' && m.waiting)).length,
      });
    }),
    http.get(`${base}/club-inquiry-blocks`, ({ params }) =>
      HttpResponse.json({
        items: [...blocks]
          .filter(([key]) => key.startsWith(`${String(params.orgId)}/`))
          .map(([, block]) => block)
          .reverse(),
      }),
    ),
    http.put(`${base}/club-inquiry-blocks/:companyId`, ({ params }) => {
      const theirs = [...rows.values()].filter(
        (row) => row.host.org_id === params.orgId && row.company.org_id === params.companyId,
      );
      if (!theirs[0]) return problem(404, 'not_found');
      const key = `${String(params.orgId)}/${String(params.companyId)}`;
      if (!blocks.has(key)) blocks.set(key, { company: theirs[0].company, created_at: tick() });
      for (const row of theirs) {
        if (waiting(row)) {
          row.status = 'declined';
          row.responded_at = tick();
          row.last_activity_at = row.responded_at;
        } else if (open(row)) end(row, 'host');
      }
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${base}/club-inquiry-blocks/:companyId`, ({ params }) => {
      blocks.delete(`${String(params.orgId)}/${String(params.companyId)}`);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`*/api/v1/admin/reports/${INQUIRY_REPORT_ID}`, () =>
      HttpResponse.json(INQUIRY_REPORT),
    ),
    http.get(`*/api/v1/admin/reports/${INQUIRY_REPORT_ID}/club-inquiry`, () =>
      HttpResponse.json({
        report_id: INQUIRY_REPORT_ID,
        club_inquiry_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f23',
        reported_side: 'company',
        company: sender,
        company_status: 'active',
        host: club,
        host_status: 'active',
        subject: RECEIVED_SUBJECT,
        taken_at: '2026-12-20T09:00:00Z',
        messages: [
          {
            message_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f24',
            sender_side: 'company',
            reported: false,
            text: 'Merhaba, etkinliğinizde stant açmak istiyoruz.',
            sent_at: '2026-12-19T09:00:00Z',
          },
          {
            message_id: '0b8f7a52-3c1e-4c55-9a51-6d2a1f0e7f22',
            sender_side: 'company',
            reported: true,
            text: `Üyelerinize toplu tanıtım mesajı da gönderin. ${'a'.repeat(80)}`,
            sent_at: '2026-12-19T09:05:00Z',
          },
        ],
      } satisfies ReportedInquiryDTO),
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
