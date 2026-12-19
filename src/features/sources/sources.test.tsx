// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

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
const { botView, CLAIM_ANCHOR, KOROBOT_ANCHOR, SOURCES_PATH } = await import('./view');
const { MOVED_PATHS } = await import('@/lib/routes');

const T = tr.sources;
const params = Promise.resolve({ locale: 'tr' });

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

async function openPage() {
  return renderWithProviders((await resolveServerTree(await Page({ params }))) as ReactElement);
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

describe('/kaynaklar sayfası (07 Ç-15; S1 B28 taslak metni, WEB-112)', () => {
  it('başlık, içindekiler, beş bölüm; #korobot ve #sahiplen çapaları; "Kulübünü bul" kulüp listesine', async () => {
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    const toc = screen.getByRole('navigation', { name: tr.legal.toc });
    expect(
      within(toc)
        .getAllByRole('link')
        .map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      [T.collected.title, '#topluyoruz'],
      [T.notCollected.title, '#toplamiyoruz'],
      [T.removal.title, '#kaldirma'],
      [T.claim.title, `#${CLAIM_ANCHOR}`],
      [T.korobot.title, `#${KOROBOT_ANCHOR}`],
    ]);
    const collected = screen.getByRole('region', { name: T.collected.title });
    expect(within(collected).getByText(T.collected.what)).toBeTruthy();
    const removal = screen.getByRole('region', { name: T.removal.title });
    expect(within(removal).getByText('Bildir').tagName).toBe('STRONG');
    const claim = screen.getByRole('region', { name: T.claim.title });
    expect(claim.id).toBe(CLAIM_ANCHOR);
    expect(within(claim).getByRole('link', { name: T.claim.cta }).getAttribute('href')).toBe(
      '/kulupler',
    );
    const korobot = screen.getByRole('region', { name: T.korobot.title });
    expect(korobot.id).toBe(KOROBOT_ANCHOR);
    expect(korobot.querySelector('code')?.textContent).toBe('robots.txt');
  });

  it('KoroBot: Linktree istisnası robots.txt sözünün ardından; "bize yaz" ayardaki adrese, ayar yoksa düz metin', async () => {
    vi.stubEnv('KORO_BOT_CONTACT', 'bot@koro.example');
    resetServerEnvForTests();
    const { unmount } = await openPage();
    const korobot = screen.getByRole('region', { name: T.korobot.title });
    const paragraphs = [...korobot.querySelectorAll('p')].map((p) => p.textContent);
    expect(paragraphs.at(-1)).toBe(T.korobot.linktree.replace(/<[^>]+>/g, ''));
    expect(within(korobot).getByRole('link', { name: 'bize yaz' }).getAttribute('href')).toBe(
      'mailto:bot@koro.example',
    );
    unmount();

    vi.stubEnv('KORO_BOT_CONTACT', '');
    resetServerEnvForTests();
    await openPage();
    const plain = screen.getByRole('region', { name: T.korobot.title });
    expect(within(plain).queryByRole('link')).toBeNull();
    expect(plain.textContent).toContain('bize yaz.');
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
