// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { BotView } from './view';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/features/public/sitemap', () => ({ loadSitemapPaths: vi.fn(async () => []) }));
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { default: Page, generateMetadata } = await import('@/app/[locale]/(public)/kaynaklar/page');
const { default: sitemap } = await import('@/app/sitemap');
const { SiteFooter } = await import('@/components/shell/site-footer');
const { resetServerEnvForTests } = await import('@/lib/env');
const { botView, KOROBOT_ANCHOR, SOURCES_PATH } = await import('./view');
const { MOVED_PATHS } = await import('@/lib/routes');

const T = tr.sources;
const params = Promise.resolve({ locale: 'tr' });

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

async function openPage() {
  const el = (await Page({ params })) as ReactElement<{ view: BotView }>;
  const render = el.type as (props: { view: BotView }) => Promise<ReactElement>;
  return renderWithProviders(await render(el.props));
}

describe('botView', () => {
  it('User-Agent bu sayfanın ayardaki alan adıyla; iletişim yoksa tanımsız', () => {
    const view = botView({
      KORO_PUBLIC_SITE_URL: 'https://koro.example',
      KORO_BOT_CONTACT: undefined,
    });
    expect(view.userAgent).toBe('KoroBot/1.0 (+https://koro.example/bot)');
    expect(view.robotsExample).toBe('User-agent: KoroBot\nDisallow: /');
    expect(view.contact).toBeUndefined();
  });

  it('iletişim mailto: ya da https: olarak', () => {
    expect(
      botView({
        KORO_PUBLIC_SITE_URL: 'https://koro.example',
        KORO_BOT_CONTACT: 'mailto:bot@koro.example',
      }).contact,
    ).toEqual({ kind: 'email', href: 'mailto:bot@koro.example', label: 'bot@koro.example' });
  });
});

describe('/kaynaklar sayfası (07 Ç-15)', () => {
  it('ne toplandığı, kaldırma, sahiplenme; KoroBot #korobot bölümünde (User-Agent /bot adresiyle, robots.txt, saklama)', async () => {
    vi.stubEnv('KORO_PUBLIC_SITE_URL', 'https://koro.example');
    vi.stubEnv('KORO_BOT_CONTACT', 'bot@koro.example');
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    const collected = screen.getByRole('region', { name: T.collected.title });
    expect(within(collected).getByText(T.notCollected.items.people)).toBeTruthy();
    expect(screen.getByRole('region', { name: T.claim.title })).toBeTruthy();
    const korobot = screen.getByRole('region', { name: T.korobot.title });
    expect(korobot.id).toBe(KOROBOT_ANCHOR);
    expect(within(korobot).getByText('KoroBot/1.0 (+https://koro.example/bot)')).toBeTruthy();
    expect(korobot.querySelector('pre')?.textContent).toBe('User-agent: KoroBot\nDisallow: /');
    expect(within(korobot).getByText(T.retention.body.replace('{days}', '7'))).toBeTruthy();
    const removal = screen.getByRole('region', { name: T.removal.title });
    expect(
      within(removal).getByRole('link', { name: 'bot@koro.example' }).getAttribute('href'),
    ).toBe('mailto:bot@koro.example');
  });

  it('iletişim ayarlanmamışsa adres satırı yok (yer tutucu yayımlanmaz), kaldırma yolu yine anlatılır', async () => {
    vi.stubEnv('KORO_BOT_CONTACT', '');
    await openPage();
    const removal = screen.getByRole('region', { name: T.removal.title });
    expect(within(removal).queryByRole('link')).toBeNull();
    expect(within(removal).getByText(T.removal.button)).toBeTruthy();
  });

  it('metadata: kanonik /kaynaklar, dizine açık; /bot kalıcı olarak #korobot bölümüne', async () => {
    const meta = await generateMetadata({ params });
    expect(String(meta.alternates?.canonical)).toMatch(/\/kaynaklar$/);
    expect(MOVED_PATHS).toContainEqual({ source: '/bot', destination: '/kaynaklar#korobot' });
    expect(meta.robots).not.toEqual({ index: false, follow: true });
  });

  it('site haritasında ve altbilgide', async () => {
    expect((await sitemap()).some((e) => e.url.endsWith(SOURCES_PATH))).toBe(true);
    expect((await sitemap()).some((e) => e.url.endsWith('/bot'))).toBe(false);
    renderWithProviders(await SiteFooter());
    expect(screen.getByRole('link', { name: tr.footer.resources }).getAttribute('href')).toContain(
      SOURCES_PATH,
    );
  });
});
