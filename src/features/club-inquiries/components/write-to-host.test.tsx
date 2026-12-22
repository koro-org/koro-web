// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ClubInquiryDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { inquiry, INQUIRY_COMPANY, INQUIRY_ID } from '@/test/fixtures/inquiry';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { WriteToHost } from './write-to-host';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const T = tr.clubInquiries;
const EVENT = '0192f0a4-3333-7000-8000-000000000001';
const PATH = `/api/v1/orgs/${INQUIRY_COMPANY}/club-inquiries`;
const HREF = `/sirket/${INQUIRY_COMPANY}/konusmalar/kulupler/${INQUIRY_ID}`;

function draw(items: ClubInquiryDTO[], over: Partial<ComponentProps<typeof WriteToHost>> = {}) {
  server.use(http.get(`*${PATH}`, () => HttpResponse.json({ items })));
  const onSent = vi.fn();
  renderWithProviders(
    <WriteToHost
      orgId={INQUIRY_COMPANY}
      host={{ kind: 'club', managed: true }}
      target={{ event_id: EVENT }}
      access="ready"
      onSent={onSent}
      {...over}
    />,
  );
  return { onSent, user: userEvent.setup() };
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: T.write.action.club }));
  const topic = screen.getByLabelText(T.form.topic);
  await waitFor(() => expect(document.activeElement).toBe(topic));
  await user.selectOptions(topic, 'sponsorship');
  await user.type(screen.getByLabelText(T.form.subject), 'Sponsorluk teklifi');
  await user.type(screen.getByLabelText(T.form.message), 'Merhaba, sponsor olmak istiyoruz.');
}
const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: T.form.submit }));

describe('Kulübe yaz (WEB-189)', () => {
  it('sınırlar göndermeden önce yazar; gönderince durum ve talebin bağlantısı (odak onda)', async () => {
    const { onSent, user } = draw([]);
    const sent: unknown[] = [];
    server.use(
      http.post(`*${PATH}`, async ({ request }) => {
        sent.push({ key: request.headers.get('Idempotency-Key'), body: await request.json() });
        return HttpResponse.json(inquiry(), { status: 201 });
      }),
    );
    await fill(user);
    for (const text of [T.form.limits.messages, T.form.limits.event, T.form.limits.daily]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByText(T.composer.privacy.company)).toBeTruthy();
    await submit(user);
    const link = await screen.findByRole('link', { name: T.write.open });
    expect(link.getAttribute('href')).toBe(HREF);
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(screen.getByRole('status').textContent).toBe(T.write.sent);
    expect(screen.getByText(T.statuses.company.sent)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(onSent).toHaveBeenCalledOnce();
    expect(sent).toEqual([
      {
        key: expect.any(String),
        body: {
          event_id: EVENT,
          topic: 'sponsorship',
          subject: 'Sponsorluk teklifi',
          message: 'Merhaba, sponsor olmak istiyoruz.',
        },
      },
    ]);
  });

  it('409 inquiry_open: ekipten biri yazmışsa var olan talep gösterilir', async () => {
    const { onSent, user } = draw([]);
    await fill(user);
    server.use(
      problem('post', PATH, { code: 'messaging.inquiry_open', status: 409 }),
      http.get(`*${PATH}`, () => HttpResponse.json({ items: [inquiry({ status: 'accepted' })] })),
    );
    await submit(user);
    expect((await screen.findByRole('link', { name: T.write.open })).getAttribute('href')).toBe(
      HREF,
    );
    expect(screen.getByRole('status').textContent).toBe(T.write.exists);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('409 inquiry_not_taken: engelden ve tarihten söz etmeyen nötr metin (WEB-203)', async () => {
    const { user } = draw([]);
    await fill(user);
    server.use(problem('post', PATH, { code: 'messaging.inquiry_not_taken', status: 409 }));
    await submit(user);
    const text = (await screen.findByRole('alert')).textContent!;
    expect(text).toContain(tr.errors.messaging.inquiry_not_taken);
    expect(text).not.toMatch(/engel|kapat|\d/i);
  });

  it('çağıranın verdiği talep (WEB-203): okunmaz; bitmişse "Bitti" ve "Yeniden yaz"', async () => {
    const reads: string[] = [];
    draw([], {
      known: { club_inquiry_id: INQUIRY_ID, status: 'accepted', ended_at: '2026-12-21T09:00:00Z' },
    });
    server.use(
      http.get(`*${PATH}`, ({ request }) => {
        reads.push(request.url);
        return HttpResponse.json({ items: [] });
      }),
    );
    expect(screen.getByText(T.statuses.ended)).toBeTruthy();
    expect(screen.getByRole('button', { name: T.write.again })).toBeTruthy();
    expect(screen.getByRole('link', { name: T.write.open }).getAttribute('href')).toBe(HREF);
    expect(reads).toEqual([]);
  });

  it('günlük sınır (429): ne zaman yeniden gönderilebileceği yazar, düğme bekler', async () => {
    const { user } = draw([]);
    await fill(user);
    server.use(
      problem(
        'post',
        PATH,
        { code: 'messaging.inquiry_daily_limit', status: 429 },
        { headers: { 'Retry-After': '28800' } },
      ),
    );
    await submit(user);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(tr.errors.messaging.inquiry_daily_limit);
    expect(alert.textContent).toContain('8 sa');
    expect(screen.getByRole('button', { name: T.form.submit }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it.each([
    ['inquiry_host_unmanaged', 422],
    ['inquiry_event_not_open', 422],
  ] as const)('%s: ne yapılacağını söyleyen metin, form yerinde kalır', async (code, status) => {
    const { user } = draw([]);
    await fill(user);
    server.use(problem('post', PATH, { code: `messaging.${code}`, status }));
    await submit(user);
    expect((await screen.findByRole('alert')).textContent).toContain(tr.errors.messaging[code]);
    expect((screen.getByLabelText(T.form.subject) as HTMLInputElement).value).toBe(
      'Sponsorluk teklifi',
    );
  });

  it('açık talep varken ikinci düğme yok; kapanmış talepte "Yeniden yaz"', async () => {
    draw([inquiry({ status: 'seen' })]);
    expect(await screen.findByRole('link', { name: T.write.open })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('kapanmış talepte son durum ve "Yeniden yaz"', async () => {
    draw([inquiry({ status: 'declined' })]);
    expect(await screen.findByRole('button', { name: T.write.again })).toBeTruthy();
    expect(screen.getByText(T.statuses.company.declined)).toBeTruthy();
  });

  it('yönetilmeyen kulüpte ve yazamayan şirkette düğme yerine nedeni', async () => {
    draw([], { host: { kind: 'club', managed: false } });
    expect(screen.getByText(T.write.unmanaged.club)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each(['pending', 'suspended', 'event'] as const)('yazılamayan durum: %s', async (access) => {
    draw([], { access });
    expect(await screen.findByText(T.write.access[access])).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('talep okunamazsa da yazılabilir (tek talep kuralı Go’da)', async () => {
    draw([]);
    server.use(problem('get', PATH, { code: 'internal_error', status: 500 }));
    expect(await screen.findByRole('button', { name: T.write.action.club })).toBeTruthy();
  });
});
