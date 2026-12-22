// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup as cleanupAll, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { type ReactElement, type ReactNode, Suspense } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  getCreateRegistrationMockHandler,
  getCreateRegistrationResponseMock,
  getGetEventFormMockHandler,
} from '@/lib/api/generated/endpoints/events/events.msw';
import type { EventFormDTO, NoticeDTO } from '@/lib/api/generated/model';
import { hasSessionCookie } from '@/lib/api/server';
import { navigationMock } from '@/test/navigation-mock';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { loadViewerRegistration } from '../server/viewer';
import { EventRegistration, RegistrationSignIn } from './event-registration';
import { RegistrationAction } from './registration-action';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/api/server', () => ({ hasSessionCookie: vi.fn(async () => true) }));
vi.mock('../server/viewer', () => ({
  loadViewerRegistration: vi.fn(async () => ({ signedIn: true })),
}));

const EVENT_ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';
const REG_ID = '0192f0a4-2222-7000-8000-000000000002';

const notice = {
  notice_version_id: '0192f0a4-3333-7000-8000-000000000003',
  kind: 'consent_text',
  purpose_code: 'event_sponsor_share',
  title: 'Sponsorla paylaşım açık rıza metni',
  body_md: 'Bilgilerin sponsorla paylaşılır.',
  body_sha256: 'c'.repeat(64),
  locale: 'tr-TR',
} as NoticeDTO;

const eventForm = {
  form_version_id: 'fv-3',
  version_no: 3,
  schema: {
    schema_version: 1,
    fields: [
      {
        key: 'motivation',
        type: 'long_text',
        required: true,
        label: { tr: 'Neden katılmak istiyorsun?' },
        purpose: { tr: 'Başvuruları değerlendirmek için' },
      },
      {
        key: 'tshirt',
        type: 'single_select',
        required: false,
        label: { tr: 'Tişört bedeni' },
        options: [
          { value: 's', label: { tr: 'S' } },
          { value: 'm', label: { tr: 'M' } },
        ],
      },
      { key: 'share', type: 'consent', required: false, consent_purpose: 'event_sponsor_share' },
    ],
  },
  answers_schema: {
    type: 'object',
    properties: {
      motivation: { type: 'string', maxLength: 800 },
      tshirt: { type: 'string', enum: ['s', 'm'] },
      share: { type: 'boolean' },
    },
    required: ['motivation'],
  },
  consent_notices: [notice],
} as unknown as EventFormDTO;

function recordRegistration(status: 'confirmed' | 'waitlisted' = 'confirmed') {
  const calls: { body: unknown; key: string | null }[] = [];
  server.use(
    getCreateRegistrationMockHandler(async ({ request }) => {
      calls.push({ body: await request.json(), key: request.headers.get('Idempotency-Key') });
      return getCreateRegistrationResponseMock({
        registration_id: REG_ID,
        status,
        waitlist_position: status === 'waitlisted' ? 4 : null,
      });
    }),
  );
  return calls;
}

const SUMMARY = {
  title: 'Go atölyesi',
  startsAt: '2026-03-10T15:00:00Z',
  timeZone: 'Europe/Istanbul',
  when: 'Sal 10 Mar · 18:00–21:00 · B-204',
  short: 'Sal 10 Mar · 18:00 · B-204',
};

/** Kayıt penceresi açık (açılış ve kapanış yok, etkinlik uzak gelecekte). */
const TIMING = {
  startsAt: '2099-03-10T15:00:00Z',
  endsAt: '2099-03-10T18:00:00Z',
  timeZone: 'Europe/Istanbul',
};

/** Sunucu HTML'i ve hidrasyon aynı sağlayıcılarla. */
function providers() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (ui: ReactNode) => (
    <NextIntlClientProvider locale="tr" messages={tr} timeZone="Europe/Istanbul">
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>
  );
  return wrap;
}

const question = 'Neden katılmak istiyorsun? (zorunlu)';
const optionalConsent = `${notice.title} (isteğe bağlı)`;

async function openForm() {
  const user = userEvent.setup();
  renderWithProviders(<EventRegistration eventId={EVENT_ID} summary={SUMMARY} />);
  await user.click(screen.getByRole('button', { name: 'Etkinliğe kaydol' }));
  await screen.findByLabelText(question);
  return user;
}

// Form açılınca iner (WEB-213): ilk açan test, modülün derlenmesini `findBy` süresinden harcamasın.
beforeAll(async () => {
  await import('./registration-form');
});

describe('EventRegistration', () => {
  it('oturumsuz kayıt penceresi her iki hesap bağlantısına da form işaretini ekler', async () => {
    vi.mocked(hasSessionCookie).mockResolvedValueOnce(false);
    const returnPath = `/etkinlikler/${EVENT_ID}-go-atolyesi`;
    const action = await RegistrationAction({
      eventId: EVENT_ID,
      returnPath,
      summary: SUMMARY,
      timing: TIMING,
    });
    renderWithProviders((await resolveServerTree(action)) as ReactElement);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Etkinliğe kaydol' }));
    const links = within(await screen.findByRole('dialog')).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      ['/giris', '/kayit'].map(
        (path) => `${path}?next=${encodeURIComponent(returnPath + '#kayit')}`,
      ),
    );
  });

  it('dönüşte etkinliğe artık erişilemiyorsa eski kartta form yerine gerekçe görünür', async () => {
    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({
      signedIn: true,
      closed: { key: 'eventUnavailable' },
    });
    const returnPath = `/etkinlikler/${EVENT_ID}-go-atolyesi`;
    window.history.replaceState(null, '', returnPath + '#kayit');
    try {
      const action = await RegistrationAction({
        eventId: EVENT_ID,
        returnPath,
        summary: SUMMARY,
        timing: TIMING,
      });
      renderWithProviders((await resolveServerTree(action)) as ReactElement);
      expect(screen.getByText(tr.events.detail.notes.eventUnavailable)).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('dönüşte görünen düğme formu bir kez açar ve kendiliğinden göndermez', async () => {
    server.use(getGetEventFormMockHandler(eventForm));
    const calls = recordRegistration();
    const path = `/etkinlikler/${EVENT_ID}-go-atolyesi`;
    window.history.replaceState(null, '', path + '#kayit');
    const rects = vi
      .spyOn(HTMLSpanElement.prototype, 'getClientRects')
      .mockImplementation(function (this: HTMLSpanElement) {
        return { length: this.closest('[hidden]') ? 0 : 1 } as DOMRectList;
      });
    try {
      renderWithProviders(
        <>
          <div hidden>
            <EventRegistration eventId={EVENT_ID} summary={{ ...SUMMARY, title: 'Gizli kart' }} />
          </div>
          <EventRegistration eventId={EVENT_ID} summary={SUMMARY} />
        </>,
      );
      await screen.findByLabelText(question);
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      expect(within(screen.getByRole('dialog')).getByText(SUMMARY.title)).toBeTruthy();
      expect(window.location.hash).toBe('');
      await userEvent.setup().click(screen.getByRole('button', { name: 'Vazgeç' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(calls).toEqual([]);
    } finally {
      rects.mockRestore();
      window.history.replaceState(null, '', '/');
    }
  });

  it('bekleme listesinde: rozet ve ikincil "Bekleme listesinden çık"; form yok', () => {
    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        registration={{ registration_id: REG_ID, status: 'waitlisted' }}
      />,
    );
    expect(screen.getByText('Bekleme listesinde')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bekleme listesinden çık' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Etkinliğe kaydol' })).toBeNull();
  });

  it('bekleme listesinde sıra yazar (BE-242)', () => {
    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        registration={{ registration_id: REG_ID, status: 'waitlisted', waitlist_position: 3 }}
      />,
    );
    expect(screen.getByText('Sıran: 3')).toBeTruthy();
  });

  it('son yer form açıkken dolduysa (409, liste kapalı) kaydın alınmadığını söyler', async () => {
    server.use(
      getGetEventFormMockHandler(eventForm),
      problem('post', `/api/v1/events/${EVENT_ID}/registrations`, {
        code: 'events.capacity_full',
        status: 409,
      }),
    );
    const user = await openForm();
    await user.type(screen.getByLabelText(question), 'Merak ediyorum.');
    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Kaydın alınmadı.');
  });

  it('onaylı kayıtta birincil eylem "Bileti göster" (WEB-099)', () => {
    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        registration={{ registration_id: REG_ID, status: 'confirmed' }}
        note={<p>48 kişi katılıyor</p>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Bileti göster' }).getAttribute('href')).toBe(
      `/biletler/${REG_ID}`,
    );
    expect(screen.getByText('Kayıtlısın')).toBeTruthy();
    expect(screen.getByText('Kaydın onaylandı')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kaydı iptal et' })).toBeTruthy();
    // Okurun kendi durumu yazılır; etkinlik satırı tek satır kuralı gereği çizilmez.
    expect(screen.queryByText('48 kişi katılıyor')).toBeNull();
  });

  it('kontenjan doluysa düğme "Bekleme listesine gir"; etkinlik satırı altında', () => {
    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        waitlist
        note={<p>Kontenjan doldu</p>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Bekleme listesine gir' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Etkinliğe kaydol' })).toBeNull();
    expect(screen.getByText('Dolu')).toBeTruthy();
    expect(screen.getByText('Kontenjan doldu')).toBeTruthy();
  });

  it('Go şemasından alanlar; zorunlu alan istemcide durur (istek yok)', async () => {
    server.use(getGetEventFormMockHandler(eventForm));
    const calls = recordRegistration();
    const user = await openForm();
    expect(screen.getByText(/Neden soruyoruz: Başvuruları değerlendirmek için/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'M' })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Tişört bedeni (isteğe bağlı)' })).toBeTruthy();
    const consent = screen.getByRole('checkbox', { name: optionalConsent }) as HTMLInputElement;
    expect(consent.checked).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));
    expect(await screen.findByText('Bu alanı doldur.')).toBeTruthy();
    expect(screen.getByLabelText(question)).toBe(document.activeElement);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('şema seçimi zorunlu kıldığında tek uyarı görünür ve ilk seçeneğe odaklanılır', async () => {
    server.use(
      getGetEventFormMockHandler({
        ...eventForm,
        answers_schema: { ...eventForm.answers_schema, required: ['motivation', 'tshirt'] },
      }),
    );
    const calls = recordRegistration();
    const user = await openForm();
    await user.type(screen.getByLabelText(question), 'Merak ediyorum.');
    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));
    const group = screen.getByRole('radiogroup', { name: 'Tişört bedeni (zorunlu)' });
    // "Sınıfını seç" (koro-ux `ogrenci-etkinlik-sorulari`, WEB-175): soruya dönük tek uyarı, genel ileti yok.
    const warning = await screen.findByText(tr.registration.chooseOne);
    expect(screen.getAllByText(tr.registration.chooseOne)).toHaveLength(1);
    expect(screen.queryByText(tr.forms.errors.choose)).toBeNull();
    expect(group.getAttribute('aria-describedby')).toContain(warning.id);
    expect(document.activeElement).toBe(within(group).getByRole('radio', { name: 'S' }));
    expect(calls).toEqual([]);
  });

  it('uzun formda hata özeti, ilgili soruya dönme bağlantısını korur', async () => {
    const fields = ['motivation', 'interest', 'experience', 'details'].map((key, index) => ({
      key,
      type: 'short_text' as const,
      required: true,
      label: { tr: index === 0 ? 'Neden katılmak istiyorsun?' : `Soru ${index + 1}` },
    }));
    server.use(
      getGetEventFormMockHandler({
        ...eventForm,
        schema: { schema_version: 1, fields },
        answers_schema: {
          type: 'object',
          properties: Object.fromEntries(fields.map(({ key }) => [key, { type: 'string' }])),
          required: fields.map(({ key }) => key),
        },
      }),
    );
    const user = await openForm();
    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));
    const summary = await screen.findByRole('alert');
    expect(within(summary).getAllByRole('link')).toHaveLength(4);
    await user.click(within(summary).getByRole('link', { name: /Soru 4/ }));
    expect(document.activeElement).toBe(screen.getByLabelText('Soru 4 (zorunlu)'));
  });

  it('gövde: yanıtlar + "evet" rızasının kanıtı + Idempotency-Key; sonuç duyurulur', async () => {
    server.use(getGetEventFormMockHandler(eventForm));
    const calls = recordRegistration();
    const user = await openForm();
    await user.type(screen.getByLabelText(question), 'Go öğrenmek');
    await user.click(screen.getByRole('radio', { name: 'M' }));
    await user.click(screen.getByRole('checkbox', { name: optionalConsent }));
    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));

    expect(await screen.findByText('Kaydın tamam.')).toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toEqual({
      form_version_id: 'fv-3',
      answers: { motivation: 'Go öğrenmek', tshirt: 'm', share: true },
      consents: [
        {
          purpose_code: 'event_sponsor_share',
          notice_version_id: notice.notice_version_id,
          text_sha256: notice.body_sha256,
        },
      ],
    });
    expect(calls[0]?.key).toMatch(/^[A-Za-z0-9_-]{8,255}$/);
  });

  it('Go alan hatası (body.answers.<key>) o alana yazılır', async () => {
    server.use(
      getGetEventFormMockHandler(eventForm),
      problem('post', `/api/v1/events/${EVENT_ID}/registrations`, {
        status: 422,
        code: 'validation_failed',
        errors: [{ location: 'body.answers.motivation', message: 'contains control characters' }],
      }),
    );
    const user = await openForm();
    await user.type(screen.getByLabelText(question), 'x');
    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));
    const field = screen.getByLabelText(question);
    await vi.waitFor(() => expect(field.getAttribute('aria-invalid')).toBe('true'));
    expect(screen.queryByText('contains control characters')).toBeNull();
  });

  it('modül hatası form düzeyinde çevrilir (doğrulama gerekli)', async () => {
    server.use(
      getGetEventFormMockHandler(eventForm),
      problem('post', `/api/v1/events/${EVENT_ID}/registrations`, {
        status: 403,
        code: 'students.verification_required',
      }),
    );
    const user = await openForm();
    await user.type(screen.getByLabelText(question), 'x');
    await user.click(screen.getByRole('button', { name: 'Kaydı tamamla' }));
    expect(await screen.findByText(/öğrenci doğrulaması gerekiyor/)).toBeTruthy();
  });

  it('web’de doldurulamayan zorunlu alan: form gösterilmez', async () => {
    server.use(
      getGetEventFormMockHandler({
        ...eventForm,
        schema: {
          schema_version: 1,
          fields: [{ key: 'sig', type: 'signature' as never, required: true }],
        },
        answers_schema: { type: 'object', properties: { sig: {} }, required: ['sig'] },
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<EventRegistration eventId={EVENT_ID} summary={SUMMARY} />);
    await user.click(screen.getByRole('button', { name: 'Etkinliğe kaydol' }));
    expect(await screen.findByText(/web’de doldurulamıyor/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kaydı tamamla' })).toBeNull();
  });
});

/** Sunucu deliğini (RegistrationAction) çözüp çizer. */
async function renderAction(props: Partial<Parameters<typeof RegistrationAction>[0]> = {}) {
  const action = await RegistrationAction({
    eventId: EVENT_ID,
    returnPath: `/etkinlikler/${EVENT_ID}-go-atolyesi`,
    summary: SUMMARY,
    timing: TIMING,
    ...props,
  });
  return renderWithProviders((await resolveServerTree(action)) as ReactElement);
}

/** Etkinlik katılımı ve bilet akışındaki UX bulguları (koro-ux R-008 K02–K06; WEB-175). */
describe('WEB-175 katılım akışı', () => {
  it('K02: son yer dolunca onaylı okur yine "Bileti göster"i görür', async () => {
    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({
      signedIn: true,
      registration: { registration_id: REG_ID, status: 'confirmed' },
      cancel: { open: true },
    });
    await renderAction({ closed: { key: 'full' }, full: true });
    expect(screen.getByRole('link', { name: 'Bileti göster' }).getAttribute('href')).toBe(
      `/biletler/${REG_ID}`,
    );
    expect(screen.queryByText('Kontenjan doldu')).toBeNull();
  });

  it('K02: kaydı olmayan ve oturumsuz okur "Dolu" görür, kayıt düğmesi yok; yedek de düğmesiz', async () => {
    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({
      signedIn: true,
      closed: { key: 'full' },
    });
    await renderAction({ closed: { key: 'full' }, full: true });
    expect(screen.getByText('Kontenjan doldu')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanupAll();

    vi.mocked(hasSessionCookie).mockResolvedValueOnce(false);
    await renderAction({ closed: { key: 'full' }, full: true });
    expect(screen.getByText('Dolu')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanupAll();

    const boundary = await RegistrationAction({
      eventId: EVENT_ID,
      returnPath: '/etkinlikler/x',
      summary: SUMMARY,
      timing: TIMING,
      closed: { key: 'full' },
    });
    renderWithProviders(<>{boundary.props.fallback}</>);
    expect(screen.getByText('Kontenjan doldu')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('K03: ziyaretçi açılıştan önce açılış saatini görür, düğme yok; açılınca "Son kayıt" satırı', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-03-01T09:00:00Z')); // İstanbul 12:00
    try {
      const timing = {
        ...TIMING,
        registrationOpensAt: '2099-03-02T07:00:00Z', // yarın 10:00
        registrationClosesAt: '2099-03-08T11:00:00Z',
      };
      vi.mocked(hasSessionCookie).mockResolvedValueOnce(false);
      await renderAction({ timing });
      expect(screen.getByText("Kayıt yarın 10:00'da açılıyor.")).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
      cleanupAll();

      vi.setSystemTime(new Date('2099-03-02T07:00:00Z'));
      vi.mocked(hasSessionCookie).mockResolvedValueOnce(false);
      await renderAction({ timing });
      expect(screen.getByRole('button', { name: 'Etkinliğe kaydol' })).toBeTruthy();
      expect(screen.getByText('Son kayıt: Paz 8 Mar 14:00')).toBeTruthy();
      cleanupAll();

      vi.setSystemTime(new Date('2099-03-08T11:00:00Z'));
      vi.mocked(hasSessionCookie).mockResolvedValueOnce(false);
      await renderAction({ timing });
      expect(screen.getByText(tr.events.detail.notes.registrationClosed)).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('K03: oturumlu okura da açılış anı ve "Son kayıt" (sunucunun kararı)', async () => {
    const moment = { timeZone: 'Europe/Istanbul', now: '2099-03-01T09:00:00Z' };
    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({
      signedIn: true,
      closed: { key: 'registrationNotOpen', at: '2099-03-01T15:00:00Z', ...moment },
    });
    await renderAction();
    expect(screen.getByText("Kayıt bugün 18:00'de açılıyor.")).toBeTruthy();
    cleanupAll();

    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({
      signedIn: true,
      form: {
        waitlist: false,
        approval: false,
        full: false,
        deadline: { key: 'registrationDeadline', at: '2099-03-01T11:00:00Z', ...moment },
      },
    });
    await renderAction();
    expect(screen.getByRole('button', { name: 'Etkinliğe kaydol' })).toBeTruthy();
    expect(screen.getByText('Son kayıt: bugün 14:00')).toBeTruthy();
  });

  it('K04: elle onaylı dolu etkinlikte "Kulüp onayına gönder" ve kulüp notu; bekleme listesi sözü yok', async () => {
    server.use(getGetEventFormMockHandler(eventForm));
    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({
      signedIn: true,
      form: { waitlist: false, approval: true, full: true },
    });
    await renderAction({ approval: true, full: true });
    expect(screen.getByText('Dolu')).toBeTruthy();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: tr.registration.approvalSend }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByLabelText(question);
    expect(within(dialog).getByText(tr.registration.approvalFullNote)).toBeTruthy();
    expect(within(dialog).queryByText(tr.registration.waitlistNote)).toBeNull();
    expect(screen.queryByRole('button', { name: tr.registration.waitlistJoin })).toBeNull();
  });

  it('K05: kayıt durumu okunamazsa form yerine "Kaydını kontrol edemedik", Yeniden dene ve Biletler', async () => {
    vi.mocked(loadViewerRegistration).mockResolvedValueOnce({ signedIn: true, unknown: true });
    await renderAction();
    expect(screen.getByText(tr.registration.unknownTitle)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Etkinliğe kaydol' })).toBeNull();
    expect(screen.getByRole('link', { name: tr.registration.toTickets }).getAttribute('href')).toBe(
      '/biletler',
    );
    navigationMock.router.refresh.mockClear();
    await userEvent.setup().click(screen.getByRole('button', { name: tr.registration.retry }));
    expect(navigationMock.router.refresh).toHaveBeenCalledTimes(1);
  });

  it('K06: onay bekleyen kayıtta "Onay talebini geri çek"; pencere koltuk devri söz vermez', async () => {
    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        registration={{ registration_id: REG_ID, status: 'pending' }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: tr.registration.withdraw }));
    const dialog = await screen.findByRole('alertdialog', { name: tr.registration.withdrawTitle });
    expect(within(dialog).getByText(tr.registration.withdrawBody)).toBeTruthy();
    expect(dialog.textContent).not.toContain('bekleme listesindeki ilk kişiye');
    expect(
      within(dialog).getByRole('button', { name: tr.registration.withdrawConfirm }),
    ).toBeTruthy();
  });

  it('K06: onaylı kayıtta son iptal anı pencerede; süre geçince iptal düğmesi yok', async () => {
    const until = {
      at: '2099-03-02T15:00:00Z',
      timeZone: 'Europe/Istanbul',
      now: '2099-03-01T09:00:00Z',
    };
    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        registration={{ registration_id: REG_ID, status: 'confirmed' }}
        cancel={{ open: true, until }}
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kaydı iptal et' }));
    const dialog = await screen.findByRole('alertdialog', { name: tr.registration.cancelTitle });
    expect(dialog.textContent).toContain(`${tr.registration.cancelBody} Son iptal: yarın 18:00.`);
    expect(dialog.textContent).not.toContain('bekleme listesindeki ilk kişiye');
    cleanupAll();

    renderWithProviders(
      <EventRegistration
        eventId={EVENT_ID}
        summary={SUMMARY}
        registration={{ registration_id: REG_ID, status: 'confirmed' }}
        cancel={{ open: false }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Bileti göster' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kaydı iptal et' })).toBeNull();
  });
});

/** WEB-151: canlı görünen ama dinlemeyen "Etkinliğe kaydol" yok; tıklama kaybolacağına düğme hazır olana dek kapalıdır. */
describe('Etkinliğe kaydol düğmesi hazır olmadan açık görünmez', () => {
  it('oturum okunurken yedek: aynı düğme kapalı, pencere tetikleyicisi değil; satır ve rozet yerinde', async () => {
    const boundary = await RegistrationAction({
      eventId: EVENT_ID,
      returnPath: '/etkinlikler/x',
      summary: SUMMARY,
      timing: TIMING,
      waitlist: true,
      note: <p>Kontenjan doldu</p>,
    });
    expect(boundary.type).toBe(Suspense);
    renderWithProviders(<>{boundary.props.fallback}</>);
    const button = screen.getByRole('button', { name: 'Bekleme listesine gir' });
    expect(button).toHaveProperty('disabled', true);
    expect(button.hasAttribute('aria-haspopup')).toBe(false);
    expect(screen.getByText('Dolu')).toBeTruthy();
    expect(screen.getByText('Kontenjan doldu')).toBeTruthy();
  });

  it.each([
    [
      'oturumsuz',
      <RegistrationSignIn
        key="signin"
        summary={SUMMARY}
        loginHref={{ pathname: '/giris', query: {} }}
        registerHref={{ pathname: '/kayit', query: {} }}
      />,
    ],
    ['oturumlu', <EventRegistration key="event" eventId={EVENT_ID} summary={SUMMARY} />],
  ])('%s: sunucu HTML’inde kapalı, hidrasyonla açılır ve pencereyi açar', async (_name, ui) => {
    const errors = vi.spyOn(console, 'error');
    server.use(getGetEventFormMockHandler(eventForm));
    const wrap = providers();
    const container = document.createElement('div');
    container.innerHTML = renderToString(wrap(ui));
    document.body.appendChild(container);
    expect(container.querySelector('button')!.disabled).toBe(true);

    await act(async () => {
      render(wrap(ui), { container, hydrate: true });
    });
    const button = screen.getByRole('button', { name: 'Etkinliğe kaydol' });
    expect(button).toHaveProperty('disabled', false);
    await userEvent.setup().click(button);
    expect(await screen.findByRole('dialog', { name: 'Etkinlik kaydı' })).toBeTruthy();
    // Hidrasyon uyuşmazlığı yok.
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
