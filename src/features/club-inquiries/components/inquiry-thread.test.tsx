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
