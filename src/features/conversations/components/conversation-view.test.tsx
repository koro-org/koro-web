// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import {
  getCloseMyConversationMockHandler,
  getCloseOrgConversationMockHandler,
  getBlockCompanyMockHandler,
  getGetMyConversationMockHandler,
  getGetOrgConversationMockHandler,
  getListMyConversationMessagesMockHandler,
  getListOrgConversationMessagesMockHandler,
  getMarkMyConversationReadMockHandler,
  getMarkOrgConversationReadMockHandler,
  getMuteOrgConversationMockHandler,
  getSendMyConversationMessageMockHandler,
  getSendOrgConversationMessageMockHandler,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { toast } from '@/components/ui/toast';
import type { ConversationDTO, MessageDTO } from '@/lib/api/generated/model';
import { ProblemBoundary } from '@/lib/api/problem-boundary';
import { meLive } from '@/test/live';
import { created, problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { cannotSendKey, ConversationView } from './conversation-view';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const C = '0192f0a4-0000-7000-8000-0000000000c1';
const ORG = '0192f0a4-0000-7000-8000-0000000000a1';

const conversation: ConversationDTO = {
  conversation_id: C,
  contact_request_id: '0192f0a4-0000-7000-8000-0000000000b1',
  company: { org_id: ORG, kind: 'company', name: 'Örnek Teknoloji', slug: 'ornek-teknoloji' },
  status: 'open',
  can_send: true,
  muted: false,
  unread_count: 1,
  last_activity_at: '2026-11-01T10:02:00Z',
  created_at: '2026-11-01T09:00:00Z',
};

function msg(n: number, mine: boolean, text: string): MessageDTO {
  return {
    message_id: `0192f0a4-0000-7000-8000-00000000000${n}`,
    conversation_id: C,
    sender_side: mine ? 'student' : 'company',
    mine,
    text,
    created_at: `2026-11-01T10:0${n}:00Z`,
  };
}

const FIRST = { items: [msg(2, false, 'Görüşme için uygun musun?'), msg(1, true, 'Merhaba')] };

function setup(initial: ConversationDTO = conversation) {
  const reads: unknown[] = [];
  const sends: unknown[] = [];
  server.use(
    getMarkMyConversationReadMockHandler(async ({ request }) => {
      reads.push(await request.json());
    }),
    getSendMyConversationMessageMockHandler(async ({ request }) => {
      const body = (await request.json()) as { text: string };
      sends.push({ body, key: request.headers.get('Idempotency-Key') });
      return { ...msg(3, true, body.text) };
    }),
    getGetMyConversationMockHandler({ ...initial, unread_count: 0 }),
    getListMyConversationMessagesMockHandler({
      items: [msg(3, true, 'Evet, uygunum.'), ...FIRST.items],
    }),
  );
  renderWithProviders(
    <ConversationView surface={{ kind: 'me' }} initial={initial} first={FIRST} />,
  );
  return { reads, sends, user: userEvent.setup() };
}

describe('ConversationView', () => {
  it('mesajlar eskiden yeniye; gönderen metinle; en yeni karşı taraf mesajıyla okundu işareti', async () => {
    const { reads } = setup();
    const [system, ...texts] = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(system).toBe('Talebi kabul ettin.');
    expect(texts[0]).toContain('Sen');
    expect(texts[0]).toContain('Merhaba');
    expect(texts[1]).toContain('Şirket');
    expect(texts[1]).toContain('Görüşme için uygun musun?');
    await waitFor(() => expect(reads).toEqual([{ message_id: msg(2, false, '').message_id }]));
    expect(screen.getByRole('note').textContent).toMatch(/iletişim bilgilerini şirket görür/);
  });

  it('sistem satırları (BE-242): e-posta paylaşımı yürürlükteyse; kapalıda yalnız kapanış; devamı varken kabul yok', () => {
    server.use(getMarkMyConversationReadMockHandler());
    const shared = { ...conversation, contact_shared_at: '2026-10-01T09:00:00Z' };
    const lines = () =>
      screen
        .getAllByRole('listitem')
        .map((li) => li.textContent)
        .filter((text) => /kabul ettin|paylaştın|kapandı\.$/.test(text ?? ''));
    const show = (initial: ConversationDTO, next_cursor?: string) =>
      renderWithProviders(
        <ConversationView
          surface={{ kind: 'me' }}
          initial={initial}
          first={{ ...FIRST, next_cursor }}
        />,
      );
    const open = show(shared);
    expect(lines()).toEqual([
      'Talebi kabul ettin.',
      'E-posta adresini Örnek Teknoloji ile paylaştın.',
    ]);
    open.unmount();
    const paged = show(shared, 'c1');
    expect(lines()).toEqual([]);
    paged.unmount();
    show({ ...shared, status: 'closed', can_send: false, closed_by: 'student' });
    expect(lines()).toEqual(['Konuşma kapandı.']);
    expect(screen.getAllByRole('listitem').at(-1)?.textContent).toBe('Konuşma kapandı.');
  });

  it('gönderim: gövde + Idempotency-Key; mesaj eklenir, kutu boşalır', async () => {
    const { sends, user } = setup();
    const box = screen.getByRole('textbox', { name: /Mesajın/ });
    await user.type(box, 'Evet, uygunum.');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0]).toMatchObject({ body: { text: 'Evet, uygunum.' } });
    expect((sends[0] as { key: string }).key).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(await screen.findByText('Evet, uygunum.')).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe('');
  });

  it('yön karakterli metin gönderilmez; gösterimde yer tutucuya çevrilir', async () => {
    server.use(getMarkMyConversationReadMockHandler());
    renderWithProviders(
      <ConversationView
        surface={{ kind: 'me' }}
        initial={conversation}
        first={{ items: [msg(1, false, 'fatura\u202Etxt.exe')] }}
      />,
    );
    expect(screen.getByText('fatura\uFFFDtxt.exe')).toBeTruthy();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: /Mesajın/ }), 'abc\u202Edef');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getAllByText(/görünmeyen özel karakterler/).length).toBeGreaterThan(0);
  });

  it('şirket: gönderimden sonraki okumada askı 403’ü eski konuşmayı ve yazma alanını kaldırır', async () => {
    server.use(
      getMarkOrgConversationReadMockHandler(),
      getSendOrgConversationMessageMockHandler({
        ...msg(3, true, 'Yanıt'),
        sender_side: 'company',
      }),
      problem('get', `/orgs/${ORG}/conversations/${C}`, {
        status: 403,
        code: 'orgs.org_suspended',
      }),
      getListOrgConversationMessagesMockHandler(FIRST),
    );
    renderWithProviders(
      <ProblemBoundary status={403} code="orgs.org_suspended" fallback={<p role="alert">Askıda</p>}>
        <ConversationView
          surface={{ kind: 'org', orgId: ORG }}
          initial={{ ...conversation, company: undefined, remaining_unanswered: 2 }}
          first={FIRST}
        />
      </ProblemBoundary>,
    );
    const user = userEvent.setup();
    expect(screen.getByText('Merhaba')).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: /^Mesaj/ }), 'Yanıt');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect(await screen.findByText('Askıda')).toBeTruthy();
    expect(screen.queryByText('Merhaba')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('şirket: 409 awaiting_reply → konuşma yeniden okunur, kutunun yerine nedeni (role=status)', async () => {
    server.use(
      problem('post', `/orgs/${ORG}/conversations/${C}/messages`, {
        status: 409,
        code: 'messaging.awaiting_reply',
      }),
      getGetOrgConversationMockHandler({ ...conversation, company: undefined, can_send: false }),
      getListOrgConversationMessagesMockHandler(FIRST),
      // Okundu işareti (görünür karşı taraf mesajı): CI'da zamanlamaya göre gidiyor, işleyicisiz kalmasın.
      getMarkOrgConversationReadMockHandler(),
    );
    renderWithProviders(
      <ConversationView
        surface={{ kind: 'org', orgId: ORG }}
        initial={{ ...conversation, company: undefined, student_user_id: ORG }}
        first={{ items: [msg(1, true, 'Merhaba')] }}
        studentProfileHref={`/sirket/${ORG}/kesif/erisim-verenler/${ORG}`}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: /^Mesaj/ }), 'Bir daha yazıyorum');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect((await screen.findByText(/Şu an mesaj gönderemezsin/)).getAttribute('role')).toBe(
      'status',
    );
    expect(screen.queryByRole('textbox', { name: /^Mesaj/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Öğrencinin profili' })).toBeTruthy();
    // Şirket görünümünde engelle/şikâyet yok.
    expect(screen.queryByRole('button', { name: /Engelle/ })).toBeNull();
  });

  it('şirket paneli (WEB-143): başlıkta ad, konu, Kapat ve Sessize al; mesajlarda gönderen; sessizlik notu yalnız sessizdeyken', async () => {
    server.use(
      getMarkOrgConversationReadMockHandler(),
      getMuteOrgConversationMockHandler(),
      getCloseOrgConversationMockHandler({
        ...conversation,
        company: undefined,
        status: 'closed',
        can_send: false,
        closed_by: 'company',
      }),
    );
    const student = { ...msg(2, false, 'İlgileniyorum.'), sender_side: 'student' as const };
    const own = { ...msg(1, true, 'Merhaba'), sender_side: 'company' as const };
    renderWithProviders(
      <ConversationView
        surface={{ kind: 'org', orgId: ORG }}
        initial={{
          ...conversation,
          company: undefined,
          subject: 'Yaz stajı',
          student_name: { first_name: 'Deniz', last_name: 'Yılmaz' },
        }}
        first={{ items: [student, own] }}
      />,
    );
    const user = userEvent.setup();
    const thread = screen.getByRole('region', { name: 'Deniz Yılmaz' });
    expect(within(thread).getByRole('heading', { level: 2, name: 'Deniz Yılmaz' })).toBeTruthy();
    expect(within(thread).getByText('Yaz stajı')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Konuşma menüsü' })).toBeNull();
    expect(screen.getByText('Sen').className).not.toContain('sr-only');
    expect(screen.getByText('Öğrenci').className).not.toContain('sr-only');

    expect(screen.queryByText(/yalnız senin bildirimlerini durdurur/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Sessize al' }));
    expect(await screen.findByText(/yalnız senin bildirimlerini durdurur/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sesi aç' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Konuşmayı kapat' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Konuşmayı kapat' }));
    expect(await screen.findByText(/Bu konuşmayı kapattın/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Konuşmayı kapat' })).toBeNull();
  });

  it('şirket paneli (BE-266): "Kalan: N" Go’dan; gönderince yerelde 1 azalır, sonra Go’nunki; 0 iken öğrencinin yanıtı bekleniyor', async () => {
    const company = { ...conversation, company: undefined, remaining_unanswered: 2 };
    let reads = 0;
    server.use(
      getMarkOrgConversationReadMockHandler(),
      getSendOrgConversationMessageMockHandler(async ({ request }) => {
        const body = (await request.json()) as { text: string };
        return { ...msg(3, true, body.text), sender_side: 'company' as const };
      }),
      getGetOrgConversationMockHandler(() => {
        reads += 1;
        // İlk okuma gönderimden hemen sonra: hak bitti, Go yazmayı kapattı.
        return { ...company, remaining_unanswered: 0, can_send: false };
      }),
      getListOrgConversationMessagesMockHandler(FIRST),
    );
    renderWithProviders(
      <ConversationView surface={{ kind: 'org', orgId: ORG }} initial={company} first={FIRST} />,
    );
    expect(
      screen.getByText('Öğrenci yanıt verene kadar en çok 5 mesaj gönderebilirsin. Kalan: 2.'),
    ).toBeTruthy();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: /^Mesaj/ }), 'Bir daha yazıyorum');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect((await screen.findByText('Öğrencinin yanıtı bekleniyor.')).getAttribute('role')).toBe(
      'status',
    );
    expect(reads).toBeGreaterThan(0);
    expect(screen.queryByRole('textbox', { name: /^Mesaj/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mesajı gönder' })).toBeNull();
  });

  it('şirket paneli: kalan hak yerelde azalır (Go yeniden okunana dek)', async () => {
    const company = { ...conversation, company: undefined, remaining_unanswered: 3 };
    server.use(
      getMarkOrgConversationReadMockHandler(),
      getSendOrgConversationMessageMockHandler(async ({ request }) => {
        const body = (await request.json()) as { text: string };
        return { ...msg(3, true, body.text), sender_side: 'company' as const };
      }),
      // Yeniden okuma düşerse ekran yerel değerde kalır.
      http.get(`*/orgs/${ORG}/conversations/${C}`, () => HttpResponse.error()),
      getListOrgConversationMessagesMockHandler(FIRST),
    );
    renderWithProviders(
      <ConversationView surface={{ kind: 'org', orgId: ORG }} initial={company} first={FIRST} />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: /^Mesaj/ }), 'Merhaba');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect(await screen.findByText(/Kalan: 2\.$/)).toBeTruthy();
  });

  it('şirket paneli: Go ad vermediyse (düzey 3 yok) ad yazılmaz', () => {
    server.use(getMarkOrgConversationReadMockHandler());
    renderWithProviders(
      <ConversationView
        surface={{ kind: 'org', orgId: ORG }}
        initial={{ ...conversation, company: undefined }}
        first={{ items: [] }}
      />,
    );
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Öğrenci konuşması');
  });

  it('429: kutu açık kalır, ileti özette', async () => {
    const { user } = setup();
    server.use(
      problem('post', `/me/conversations/${C}/messages`, { status: 429, code: 'rate_limited' }),
    );
    await user.type(screen.getByRole('textbox', { name: /Mesajın/ }), 'Merhaba');
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect(await screen.findByText(/Çok fazla deneme/)).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /Mesajın/ })).toBeTruthy();
  });

  it('kapatma onaylı ve kalıcı: yanıttaki durum gösterilir, kutu kapanır', async () => {
    server.use(
      getCloseMyConversationMockHandler({
        ...conversation,
        status: 'closed',
        can_send: false,
        closed_by: 'student',
        closed_at: '2026-11-01T11:00:00Z',
      }),
    );
    const { user } = setup();
    // WEB-111: kapatma "Konuşma menüsü"nde, onay penceresiyle.
    await user.click(screen.getByRole('button', { name: 'Konuşma menüsü' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Konuşmayı kapat' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/ikiniz de yeni mesaj yazamazsınız/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Konuşmayı kapat' }));
    expect(await screen.findByText(/Bu konuşmayı kapattın/)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /Mesajın/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Konuşma menüsü' }));
    expect(screen.queryByRole('menuitem', { name: 'Konuşmayı kapat' })).toBeNull();
  });

  it('öğrenci (WEB-145): engelleme menüde ve onaylı; sonra konuşma yeniden okunur; altta düğme yok, iletişim notu yazma kutusunun altında', async () => {
    const blocks: string[] = [];
    server.use(
      getBlockCompanyMockHandler(({ request }) => {
        blocks.push(new URL(request.url).pathname);
      }),
    );
    const { user } = setup();
    expect(screen.queryByRole('button', { name: 'Şirketi engelle' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kuruluşu şikâyet et' })).toBeNull();
    const reply = screen.getByRole('region', { name: 'Mesaj yaz' });
    expect(within(reply).getByRole('note').textContent).toMatch(
      /iletişim bilgilerini şirket görür/,
    );
    // "Mesajın" etiketi görünmez ama alanın erişilebilir adı.
    expect(within(reply).getByRole('textbox', { name: 'Mesajın' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Konuşma menüsü' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Şirketi engelle' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/iletişim talebi gönderemeyecek/)).toBeTruthy();
    expect(blocks).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Şirketi engelle' }));
    await waitFor(() => expect(blocks).toEqual([`/api/v1/me/company-blocks/${ORG}`]));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});

describe('mesaj şikâyeti (BE-162b)', () => {
  it('öğrenci (WEB-145): balonda düğme yok; menüde "Şikâyet et" → yalnız şirketin mesajları + şirket, en yeni mesaj seçili; gövde gerekçe + açıklama, Idempotency-Key', async () => {
    const reports: { url: string; body: unknown; key: string | null }[] = [];
    server.use(
      created(
        '/api/v1/me/conversations/:conversationId/messages/:messageId/report',
        async ({ request }) => {
          reports.push({
            url: new URL(request.url).pathname,
            body: await request.json(),
            key: request.headers.get('Idempotency-Key'),
          });
          return { report_id: '0192f0a4-0000-7000-8000-0000000000e1' };
        },
      ),
    );
    const success = vi.spyOn(toast, 'success');
    const { user } = setup();
    const messages = screen.getByRole('region', { name: 'Mesajlar' });
    expect(within(messages).queryAllByRole('button', { name: /Şikâyet et/ })).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Konuşma menüsü' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Şikâyet et' }));
    const dialog = await screen.findByRole('dialog', { name: 'Şikâyet et' });
    const choices = within(
      within(dialog).getByRole('group', { name: 'Neyi şikâyet ediyorsun?' }),
    ).getAllByRole('radio');
    // Kendi mesajın ("Merhaba") seçenek değil; şirketin mesajı ve şirketin kendisi var.
    expect(choices.map((c) => c.closest('label')?.textContent)).toEqual([
      expect.stringContaining('Görüşme için uygun musun?'),
      'Şirketin kendisi: Örnek Teknoloji',
    ]);
    expect((choices[0] as HTMLInputElement).checked).toBe(true);
    expect(
      within(dialog).getByText(/öncesindeki 5 mesaj moderatörlere iletilir; karşı taraf kimin/),
    ).toBeTruthy();
    await user.click(await within(dialog).findByRole('radio', { name: 'Taciz ya da zorbalık' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Açıklama/ }), 'Israrlı ve kaba');
    await user.click(within(dialog).getByRole('button', { name: 'Şikâyeti gönder' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(success).toHaveBeenCalledWith(expect.stringMatching(/^Şikâyetin alındı/));
    expect(reports).toEqual([
      {
        url: `/api/v1/me/conversations/${C}/messages/${msg(2, false, '').message_id}/report`,
        body: { reason: 'harassment', details: 'Israrlı ve kaba' },
        key: expect.stringMatching(/^[A-Za-z0-9_-]{8,}$/),
      },
    ]);
    success.mockRestore();
  });

  it('öğrenci (WEB-145): menüden şirketin kendisi şikâyet edilir (target_type=org)', async () => {
    const bodies: unknown[] = [];
    server.use(
      created('/api/v1/reports', async ({ request }) => {
        bodies.push(await request.json());
        return { report_id: '0192f0a4-0000-7000-8000-0000000000e2' };
      }),
    );
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Konuşma menüsü' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Şikâyet et' }));
    const dialog = await screen.findByRole('dialog', { name: 'Şikâyet et' });
    await user.click(
      within(dialog).getByRole('radio', { name: 'Şirketin kendisi: Örnek Teknoloji' }),
    );
    expect(within(dialog).getByText(/Kuruluş şikâyet edenin kim olduğunu öğrenmez/)).toBeTruthy();
    await user.click(
      await within(dialog).findByRole('radio', { name: 'İstenmeyen içerik (spam)' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Şikâyeti gönder' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodies).toEqual([
      expect.objectContaining({ target_type: 'org', target_id: ORG, reason: 'spam' }),
    ]);
  });

  it('şirket: öğrencinin mesajı kendi yolundan; ekibin mesajında düğme yok; açık şikâyet (200) "zaten"', async () => {
    const urls: string[] = [];
    server.use(
      getMarkOrgConversationReadMockHandler(),
      http.post(
        '*/api/v1/orgs/:orgId/conversations/:conversationId/messages/:messageId/report',
        ({ request }) => {
          urls.push(new URL(request.url).pathname);
          return HttpResponse.json({ report_id: 'r1' }, { status: 200 });
        },
      ),
    );
    const student = {
      ...msg(2, false, 'Merhaba, ilgileniyorum.'),
      sender_side: 'student' as const,
    };
    const team = { ...msg(1, false, 'Ekipten yazıyorum'), sender_side: 'company' as const };
    renderWithProviders(
      <ConversationView
        surface={{ kind: 'org', orgId: ORG }}
        initial={{ ...conversation, company: undefined }}
        first={{ items: [student, team] }}
      />,
    );
    const user = userEvent.setup();
    const [teamItem, studentItem] = screen.getAllByRole('listitem');
    expect(within(teamItem!).queryByRole('button', { name: 'Mesajı şikâyet et' })).toBeNull();
    await user.click(within(studentItem!).getByRole('button', { name: 'Mesajı şikâyet et' }));
    await user.click(await screen.findByRole('radio', { name: 'İstenmeyen içerik (spam)' }));
    await user.click(screen.getByRole('button', { name: 'Şikâyeti gönder' }));
    expect(await screen.findByText(/açık bir şikâyetin zaten var/)).toBeTruthy();
    expect(urls).toEqual([
      `/api/v1/orgs/${ORG}/conversations/${C}/messages/${student.message_id}/report`,
    ]);
  });
});

describe('gerçek zamanlı sinyal (BE-162b)', () => {
  it('bu konuşmanın sinyali REST’ten yeniden okutur; başka konuşmanınki okutmaz', async () => {
    const OTHER = '0192f0a4-0000-7000-8000-0000000000c2';
    let gets = 0;
    server.use(
      meLive.addEventListener('connection', ({ client }) => {
        client.send(JSON.stringify({ type: 'message', conversation_id: OTHER, at: 'x' }));
        setTimeout(() => {
          client.send(JSON.stringify({ type: 'message', conversation_id: C, at: 'x' }));
        }, 50);
      }),
    );
    setup();
    server.use(
      getGetMyConversationMockHandler(() => {
        gets += 1;
        return { ...conversation, unread_count: 0 };
      }),
    );
    expect(await screen.findByText('Evet, uygunum.')).toBeTruthy();
    expect(gets).toBe(1);
  });
});

describe('cannotSendKey', () => {
  it('kim kapattı (engel söylenmez) ve açıkken yüzeye göre neden', () => {
    expect(cannotSendKey({ status: 'closed', closed_by: 'student' }, { kind: 'me' })).toBe(
      'closedByYou',
    );
    expect(
      cannotSendKey({ status: 'closed', closed_by: 'student' }, { kind: 'org', orgId: ORG }),
    ).toBe('closedByStudent');
    expect(cannotSendKey({ status: 'closed', closed_by: 'company' }, { kind: 'me' })).toBe(
      'closedByCompany',
    );
    expect(cannotSendKey({ status: 'open' }, { kind: 'org', orgId: ORG })).toBe(
      'cannotSendCompany',
    );
    // BE-266: kalan hak 0 → öğrencinin yanıtı bekleniyor; hak varken yazılamıyorsa öteki neden (ör. askı).
    expect(
      cannotSendKey({ status: 'open', remaining_unanswered: 0 }, { kind: 'org', orgId: ORG }),
    ).toBe('awaitingStudentReply');
    expect(
      cannotSendKey({ status: 'open', remaining_unanswered: 2 }, { kind: 'org', orgId: ORG }),
    ).toBe('cannotSendCompany');
    expect(cannotSendKey({ status: 'open', remaining_unanswered: 0 }, { kind: 'me' })).toBe(
      'cannotSendStudent',
    );
  });
});
