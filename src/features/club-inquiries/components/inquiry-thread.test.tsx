// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ClubInquiryDTO, ClubInquiryMessageDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import {
  inquiry,
  INQUIRY_CLUB,
  INQUIRY_COMPANY,
  INQUIRY_ID,
  inquiryMessage,
} from '@/test/fixtures/inquiry';
import { problem, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import type { InquirySurface } from '../api';
import { InquiryThread } from './inquiry-thread';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const T = tr.clubInquiries;
const COMPOSER = tr.conversations.composer;
const COMPANY: InquirySurface = { orgId: INQUIRY_COMPANY, kind: 'company' };
const CLUB: InquirySurface = { orgId: INQUIRY_CLUB, kind: 'club' };
const SENT = `/api/v1/orgs/${INQUIRY_COMPANY}/club-inquiries/${INQUIRY_ID}`;
const RECEIVED = `/api/v1/orgs/${INQUIRY_CLUB}/received-inquiries/${INQUIRY_ID}`;
const BLOCK = `/api/v1/orgs/${INQUIRY_CLUB}/club-inquiry-blocks/${INQUIRY_COMPANY}`;
const FIRST = inquiryMessage(1, 'company', 'Merhaba, sponsor olmak istiyoruz.');

/** Sunucudaki talep: okuma hep buradan; eylemler `state`'i değiştirir. */
function backend(
  path: string,
  state: { inquiry: ClubInquiryDTO; messages: ClubInquiryMessageDTO[] },
) {
  const sent: { url: string; key: string | null; body: unknown }[] = [];
  const record = async (request: Request) => {
    const text = await request.text();
    sent.push({
      url: new URL(request.url).pathname,
      key: request.headers.get('Idempotency-Key'),
      body: text ? JSON.parse(text) : undefined,
    });
  };
  server.use(
    http.get(`*${path}`, () =>
      HttpResponse.json({ inquiry: state.inquiry, messages: [...state.messages].reverse() }),
    ),
    http.post(`*${path}/respond`, async ({ request }) => {
      await record(request);
      const body = sent.at(-1)!.body as { decision: ClubInquiryDTO['status']; message?: string };
      state.inquiry = {
        ...state.inquiry,
        status: body.decision,
        can_send: body.decision === 'accepted',
      };
      if (body.message) state.messages.push(inquiryMessage(5, 'host', body.message));
      return HttpResponse.json(state.inquiry);
    }),
    http.post(`*${path}/withdraw`, async ({ request }) => {
      await record(request);
      state.inquiry = { ...state.inquiry, status: 'withdrawn', can_send: false };
      return HttpResponse.json(state.inquiry);
    }),
    http.post(`*${path}/end`, async ({ request }) => {
      await record(request);
      state.inquiry = {
        ...state.inquiry,
        can_send: false,
        ended_at: '2026-12-21T09:00:00Z',
        ended_by: path === SENT ? 'company' : 'host',
      };
      return HttpResponse.json(state.inquiry);
    }),
    http.post(`*${path}/report`, async ({ request }) => {
      await record(request);
      return HttpResponse.json({ status: 'open' }, { status: 201 });
    }),
    http.put(`*${BLOCK}`, async ({ request }) => {
      await record(request);
      state.inquiry = {
        ...state.inquiry,
        ...(state.inquiry.status === 'accepted'
          ? { ended_at: '2026-12-21T09:00:00Z', ended_by: 'host' as const }
          : { status: 'declined' as const }),
        can_send: false,
        company_blocked: true,
      };
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`*${BLOCK}`, async ({ request }) => {
      await record(request);
      state.inquiry = { ...state.inquiry, company_blocked: false };
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`*${path}/messages`, async ({ request }) => {
      await record(request);
      const { text } = sent.at(-1)!.body as { text: string };
      const added = inquiryMessage(6, path === SENT ? 'company' : 'host', text);
      state.messages.push(added);
      const left = state.inquiry.remaining_unanswered;
      if (left !== undefined) {
        state.inquiry = {
          ...state.inquiry,
          remaining_unanswered: left - 1,
          can_send: left > 1,
        };
      }
      return HttpResponse.json(added, { status: 201 });
    }),
  );
  return sent;
}

function open(surface: InquirySurface, first: ClubInquiryDTO, messages = [FIRST]) {
  const sent = backend(surface === COMPANY ? SENT : RECEIVED, {
    inquiry: first,
    messages: [...messages],
  });
  renderWithProviders(
    <InquiryThread
      surface={surface}
      first={{ inquiry: first, messages: [...messages].reverse() }}
    />,
  );
  return { sent, user: userEvent.setup() };
}

const status = (text: string | RegExp) =>
  screen.getAllByRole('status').find((el) => el.textContent?.match(text));

beforeEach(() => {
  navigationMock.router.refresh.mockClear();
});

describe('kulüp talebi yanıtlar', () => {
  const received = () => inquiry({ status: 'seen', can_send: false });

  it('kabulden önce yazma kutusu yok; "İlgileniyoruz" mesajla gider, odak yazma alanına, sonuç canlı bölgede', async () => {
    const { sent, user } = open(CLUB, received());
    expect(screen.queryByLabelText(COMPOSER.labelCompany)).toBeNull();
    expect(screen.getByText(T.composer.privacy.host)).toBeTruthy();
    await user.type(screen.getByLabelText(T.answer.message), '  Memnun oluruz.  ');
    await user.click(screen.getByRole('button', { name: T.answer.accept }));
    const composer = await screen.findByLabelText(COMPOSER.labelCompany);
    await waitFor(() => expect(document.activeElement).toBe(composer));
    expect(status(T.notes.host.accepted)).toBeTruthy();
    expect(await screen.findByText('Memnun oluruz.')).toBeTruthy();
    expect(sent).toEqual([
      {
        url: `${RECEIVED}/respond`,
        key: expect.any(String),
        body: { decision: 'accepted', message: 'Memnun oluruz.' },
      },
    ]);
    expect(navigationMock.router.refresh).toHaveBeenCalled();
  });

  it('"Uygun değil" onay ister; sonra yazma ve yanıt bölümü kalkar, odak konu başlığında', async () => {
    const { sent, user } = open(CLUB, received());
    await user.click(screen.getByRole('button', { name: T.answer.decline }));
    const dialog = await screen.findByRole('alertdialog', { name: T.answer.declineTitle });
    expect(sent).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: T.answer.declineConfirm }));
    await waitFor(() => expect(status(T.notes.host.declined)).toBeTruthy());
    expect(sent[0]!.body).toEqual({ decision: 'declined' });
    expect(screen.queryByRole('textbox')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: 'Sponsorluk teklifi' }),
      ),
    );
  });

  it('talep bu arada geri çekildiyse (409) güncel hâli okunur', async () => {
    const { user } = open(CLUB, received());
    server.use(
      problem('post', `${RECEIVED}/respond`, { code: 'messaging.invalid_state', status: 409 }),
      http.get(`*${RECEIVED}`, () =>
        HttpResponse.json({
          inquiry: inquiry({ status: 'withdrawn', can_send: false }),
          messages: [FIRST],
        }),
      ),
    );
    await user.click(screen.getByRole('button', { name: T.answer.accept }));
    await waitFor(() => expect(status(/talebini geri çekti/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: T.answer.accept })).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })),
    );
  });
});

describe('şirket yazar', () => {
  it('taraflar kurum adıyla; kalan mesaj ve kişisel bilgi uyarısı kutunun altında', () => {
    open(COMPANY, inquiry({ status: 'accepted', remaining_unanswered: 3 }), [
      FIRST,
      inquiryMessage(2, 'host', 'Konuşalım.'),
    ]);
    const [mine, theirs] = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(mine!.textContent).toContain('Örnek Teknoloji');
    expect(theirs!.textContent).toContain('Robotik Kulübü');
    expect(
      screen.getByText('Yanıt gelene kadar en çok 3 mesaj yazabilirsin. Kalan: 3.'),
    ).toBeTruthy();
    expect(screen.getByText(T.composer.privacy.company)).toBeTruthy();
    // Kabul edilen talep geri çekilmez.
    expect(screen.queryByRole('button', { name: T.thread.withdraw })).toBeNull();
  });

  it('son hakkını kullanınca kutu kalkar, odak başlığa gider, ne bekleneceği yazar', async () => {
    const { sent, user } = open(COMPANY, inquiry({ status: 'seen', remaining_unanswered: 1 }));
    await user.type(screen.getByLabelText(COMPOSER.labelCompany), 'Bütçemiz hazır.');
    await user.click(screen.getByRole('button', { name: COMPOSER.submit }));
    expect(
      await screen.findByText(
        '3 mesaj hakkını kullandın. Robotik Kulübü yanıt verince yeniden yazabilirsin.',
      ),
    ).toBeTruthy();
    expect(await screen.findByText('Bütçemiz hazır.')).toBeTruthy();
    expect(sent[0]!.body).toEqual({ text: 'Bütçemiz hazır.' });
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })),
    );
  });

  it('geri çeker: onaydan sonra yazışma kapanır', async () => {
    const { user } = open(COMPANY, inquiry({ remaining_unanswered: 2 }));
    await user.click(screen.getByRole('button', { name: T.thread.withdraw }));
    const dialog = await screen.findByRole('alertdialog', { name: T.thread.withdrawTitle });
    await user.click(within(dialog).getByRole('button', { name: T.thread.withdrawConfirm }));
    await waitFor(() => expect(status(T.notes.company.withdrawn)).toBeTruthy());
    expect(screen.queryByRole('textbox')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })),
    );
  });
});

const HOST_REPLY = inquiryMessage(2, 'host', 'Konuşalım.');
const menu = () => screen.getByRole('button', { name: T.thread.menu });
const item = (name: string) => screen.findByRole('menuitem', { name });

describe('yazışmayı bitirme (WEB-203)', () => {
  it.each([
    ['şirket', COMPANY, SENT, T.notes.company.ended.company],
    ['kulüp', CLUB, RECEIVED, T.notes.host.ended.host],
  ] as const)(
    '%s bitirir: onay ister, sonra yazma kutusu ve düğme kalkar, kimin bitirdiği yazar',
    async (_, surface, path, note) => {
      const { sent, user } = open(surface, inquiry({ status: 'accepted' }), [FIRST, HOST_REPLY]);
      await user.click(screen.getByRole('button', { name: T.thread.end }));
      const dialog = await screen.findByRole('alertdialog', { name: T.thread.endTitle });
      expect(dialog.textContent).toContain('Bunu geri alamazsın.');
      expect(sent).toEqual([]);
      await user.click(within(dialog).getByRole('button', { name: T.thread.end }));
      await waitFor(() => expect(status(note)).toBeTruthy());
      expect(sent.map((s) => s.url)).toEqual([`${path}/end`]);
      expect(screen.getByText(T.statuses.ended)).toBeTruthy();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: T.thread.end })).toBeNull();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })),
      );
    },
  );

  it('karşı taraf bitirdiyse adıyla yazar; şirkete "yeni talep gönder" denmez', () => {
    open(
      COMPANY,
      inquiry({
        status: 'accepted',
        can_send: false,
        ended_at: '2026-12-21T09:00:00Z',
        ended_by: 'host',
      }),
      [FIRST, HOST_REPLY],
    );
    expect(status('Robotik Kulübü yazışmayı bitirdi. Yeni mesaj yazılamaz.')).toBeTruthy();
    expect(screen.queryByText(/yeni bir talep/)).toBeNull();
  });

  it('yalnız süren yazışma bitirilir: yanıt bekleyende düğme yok', () => {
    open(COMPANY, inquiry({ status: 'seen', remaining_unanswered: 2 }));
    expect(screen.queryByRole('button', { name: T.thread.end })).toBeNull();
  });
});

describe('şikâyet (WEB-203)', () => {
  const submitReport = async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) => {
    await user.click(
      // Şikâyetin alanları pencere açılınca iner (WEB-213).
      await within(dialog).findByRole('radio', {
        name: tr.feed.report.reasons.scam_or_misleading_job,
      }),
    );
    await user.click(within(dialog).getByRole('button', { name: tr.feed.report.submit }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };

  it('karşı taraf yazmadıysa şirkette menü çizilmez', () => {
    open(COMPANY, inquiry({ status: 'seen', remaining_unanswered: 2 }));
    expect(screen.queryByRole('button', { name: T.thread.menu })).toBeNull();
  });

  it('şirket yalnız karşı tarafın mesajını seçer; bildirilmediği yazar', async () => {
    const { sent, user } = open(COMPANY, inquiry({ status: 'accepted' }), [FIRST, HOST_REPLY]);
    await user.click(menu());
    await user.click(await item(T.report.title));
    const dialog = await screen.findByRole('dialog', { name: T.report.title });
    expect(within(dialog).getByText(T.report.note)).toBeTruthy();
    expect(T.report.note).toContain('Karşı tarafa bildirilmez.');
    const what = within(dialog).getByRole('group', { name: T.report.what });
    expect(within(what).getAllByRole('radio')).toHaveLength(1);
    expect(within(what).getByRole('radio', { name: /Konuşalım/ })).toBeTruthy();
    // Şirketin menüsünde talep almayı kapatma yok.
    await submitReport(user, dialog);
    expect(sent).toEqual([
      {
        url: `${SENT}/report`,
        key: expect.any(String),
        body: { reason: 'scam_or_misleading_job', message_id: HOST_REPLY.message_id },
      },
    ]);
    await waitFor(() => expect(document.activeElement).toBe(menu()));
    await user.click(menu());
    await item(T.report.title);
    expect(screen.queryByRole('menuitem', { name: T.thread.block })).toBeNull();
  });

  it('kulüp talebin kendisini (mesaj kimliği gitmez) ya da şirketin mesajını şikâyet eder', async () => {
    const { sent, user } = open(CLUB, inquiry({ status: 'seen', can_send: false }));
    await user.click(menu());
    await user.click(await item(T.report.title));
    const dialog = await screen.findByRole('dialog', { name: T.report.title });
    const what = within(dialog).getByRole('group', { name: T.report.what });
    const [whole, message] = within(what).getAllByRole('radio') as HTMLInputElement[];
    expect(whole!.checked).toBe(true);
    expect(message).toBeTruthy();
    await submitReport(user, dialog);
    expect(sent[0]).toMatchObject({
      url: `${RECEIVED}/report`,
      body: { reason: 'scam_or_misleading_job' },
    });
    expect(sent[0]!.body).not.toHaveProperty('message_id');
  });
});

describe('şirketten talep almayı kapatma (WEB-203)', () => {
  it('onay sonuçlarını söyler; kapatınca talep kapanır, yerinde yeniden açılır', async () => {
    const { sent, user } = open(CLUB, inquiry({ status: 'seen', can_send: false }));
    await user.click(menu());
    await user.click(await item(T.thread.block));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain(T.thread.blockBody);
    expect(sent).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: T.thread.blockConfirm }));
    expect(await screen.findByText('Örnek Teknoloji şirketinden talep almıyorsun.')).toBeTruthy();
    expect(status(T.notes.host.declined)).toBeTruthy();
    expect(screen.queryByRole('button', { name: T.answer.accept })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(menu()));

    await user.click(screen.getByRole('button', { name: T.thread.unblock }));
    await waitFor(() =>
      expect(screen.queryByText('Örnek Teknoloji şirketinden talep almıyorsun.')).toBeNull(),
    );
    expect(sent.map((s) => s.url)).toEqual([BLOCK, BLOCK]);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })),
    );
  });

  it('şirketin ekranında engelden söz edilmez', () => {
    // Go alanı şirkete hiç vermez; verse de çizilmez.
    open(COMPANY, inquiry({ status: 'declined', can_send: false, company_blocked: true }), [
      FIRST,
      HOST_REPLY,
    ]);
    expect(document.body.textContent).not.toMatch(/engel|talep almıyor/i);
    expect(screen.queryByRole('button', { name: T.thread.unblock })).toBeNull();
  });
});

describe('menüdeki sayı (WEB-203)', () => {
  it('okunmamışı kapatmış olabilecek açılışta kabuk yenilenir; yanıt bekleyen talepte yenilenmez', () => {
    open(COMPANY, inquiry({ status: 'accepted' }), [FIRST, HOST_REPLY]);
    expect(navigationMock.router.refresh).toHaveBeenCalledOnce();
    navigationMock.router.refresh.mockClear();
    open(CLUB, inquiry({ status: 'seen', can_send: false }));
    expect(navigationMock.router.refresh).not.toHaveBeenCalled();
  });
});
