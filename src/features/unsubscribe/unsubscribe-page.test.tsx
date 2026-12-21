// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createTranslator } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getConfirmUnsubscribeMockHandler,
  getGetUnsubscribeLinkMockHandler,
} from '@/lib/api/generated/endpoints/consent/consent.msw';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getTranslations: async (arg: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg.namespace) as never,
    }),
}));

const { default: Page } = await import('@/app/[locale]/(email)/abonelikten-cik/[token]/page');
const { metadata: groupMetadata } = await import('@/app/[locale]/(email)/layout');

const TOKEN = 'AQEBkPAKexwXfS6POhI0VniavA-_AAAAAGdnfHgCazFDmVsbtS3ewS3gsw7aQ-VnBtDlPdnNlG_WmY1sK4o';
const GO_PATH = '/api/v1/unsubscribe-links/:token';
const T = tr.unsubscribe;

async function openPage(token = TOKEN) {
  const ui = await Page({ params: Promise.resolve({ locale: 'tr', token }) });
  return renderWithProviders(ui);
}

function postRecorder() {
  const posts: Request[] = [];
  server.use(
    getConfirmUnsubscribeMockHandler(({ request }) => {
      posts.push(request.clone());
    }),
  );
  return posts;
}

beforeEach(() => {
  server.use(getGetUnsubscribeLinkMockHandler({ purpose_code: 'commercial_email' }));
});

describe('/abonelikten-cik/[token]', () => {
  it('grup dizine kapalı ve Referer göndermez', () => {
    expect(groupMetadata).toEqual({
      robots: { index: false, follow: false },
      referrer: 'no-referrer',
    });
  });

  it('GET yalnız amacı gösterir, istek göndermez; düğme POST eder → çıkışın alındı', async () => {
    const posts = postRecorder();
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    expect(screen.getByText(new RegExp(T.purposes.commercial_email))).toBeTruthy();
    const button = screen.getByRole('button', { name: T.submit });
    expect(posts).toHaveLength(0);

    await userEvent.setup().click(button);

    const done = await screen.findByRole('heading', { name: T.doneTitle });
    expect(document.activeElement).toBe(done);
    expect(screen.queryByRole('button', { name: T.submit })).toBeNull();
    expect(posts).toHaveLength(1);
    expect(new URL(posts[0]!.url).pathname).toBe(`/api/v1/unsubscribe-links/${TOKEN}`);
    expect(screen.getByRole('link', { name: T.homeLink }).getAttribute('href')).toBe('/');
  });

  it('düğmede Go 422 → "Seni listeden çıkaramadık." + tek genel ileti, "Tekrar dene" düğmeye döner', async () => {
    server.use(problem('post', GO_PATH, { code: 'consent.invalid_unsubscribe_link', status: 422 }));
    await openPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: T.submit }));
    const failed = await screen.findByRole('heading', { name: T.failedTitle });
    expect(document.activeElement).toBe(failed);
    expect(screen.getByText(tr.errors.consent.invalid_unsubscribe_link)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: T.retry }));
    expect(screen.getByRole('button', { name: T.submit })).toBeTruthy();
  });

  it.each([
    [
      'Go 422',
      () => problem('get', GO_PATH, { code: 'consent.invalid_unsubscribe_link', status: 422 }),
    ],
    ['biçim dışı belirteç', null],
  ])(
    'geçersiz bağlantı (%s) → tek genel ileti + hesaptan çıkma yolu, düğme yok',
    async (_, handler) => {
      if (handler) server.use(handler());
      await openPage(handler ? TOKEN : 'a.b');
      expect(screen.getByRole('heading', { level: 1, name: T.invalid })).toBeTruthy();
      expect(screen.getByText(T.invalidHelp)).toBeTruthy();
      expect(screen.getByRole('link', { name: T.homeLink }).getAttribute('href')).toBe('/');
      expect(screen.queryByRole('button')).toBeNull();
    },
  );

  it('Go’ya ulaşılamıyor → yeniden deneme iletisi, düğme yok', async () => {
    server.use(http.get(`*${GO_PATH}`, () => HttpResponse.error()));
    await openPage();
    expect(screen.getByText(T.unavailable)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sayfa alıcıyı ya da rıza durumunu göstermez (metin her durumda aynı)', async () => {
    const { container } = await openPage();
    expect(container.textContent).not.toMatch(/@|izniniz|iznin var|abonesin/i);
    expect(container.textContent).not.toContain(TOKEN);
  });
});
