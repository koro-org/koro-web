// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ProductsView } from './view';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

vi.mock('next/server', () => ({ connection: vi.fn(async () => {}) }));
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { default: Page, generateMetadata } =
  await import('@/app/[locale]/(public)/urunlerimiz/page');
const { SiteFooter } = await import('@/components/shell/site-footer');
const { resetServerEnvForTests } = await import('@/lib/env');
const { PRODUCTS_PATH, productsView } = await import('./view');

const T = tr.products;
const params = Promise.resolve({ locale: 'tr' });

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

/** Sayfa async sunucu bileşeni (`ProductsPage`) döndürür; test onu da çözüp çizer. */
async function openPage() {
  const el = (await Page({ params })) as ReactElement<{ view: ProductsView }>;
  const render = el.type as (props: { view: ProductsView }) => Promise<ReactElement>;
  return renderWithProviders(await render(el.props));
}

describe('productsView', () => {
  it('boş değerler tanımsız', () => {
    expect(productsView({ KORO_KOALA_URL: '', KORO_PARENT_COMPANY_NAME: '' })).toEqual({
      koalaUrl: undefined,
      parentCompanyName: undefined,
    });
  });
});

describe('/urunlerimiz', () => {
  it('ayar yokken Koala bağlantısı yok, yakında metni ve genel cümle', async () => {
    vi.stubEnv('KORO_KOALA_URL', '');
    vi.stubEnv('KORO_PARENT_COMPANY_NAME', '');
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.title })).toBeTruthy();
    expect(screen.getByRole('heading', { name: T.koro.title })).toBeTruthy();
    expect(screen.getByRole('heading', { name: T.koala.title })).toBeTruthy();
    expect(screen.getByText(T.description)).toBeTruthy();
    expect(screen.getByText(T.koala.soon)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('Koala adresi ve unvan verilince dış bağlantı (noopener noreferrer) ve unvan cümlesi', async () => {
    vi.stubEnv('KORO_KOALA_URL', 'https://koala.example/');
    vi.stubEnv('KORO_PARENT_COMPANY_NAME', 'Örnek Teknoloji A.Ş.');
    await openPage();
    const link = screen.getByRole('link', { name: new RegExp(T.koala.link) });
    expect(link.getAttribute('href')).toBe('https://koala.example/');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(
      screen.getByText(T.parentCompany.replace('{name}', 'Örnek Teknoloji A.Ş.')),
    ).toBeTruthy();
    expect(screen.queryByText(T.koala.soon)).toBeNull();
  });

  it('geçersiz Koala adresi env doğrulamasında reddedilir', async () => {
    vi.stubEnv('KORO_KOALA_URL', 'javascript:alert(1)');
    await expect(openPage()).rejects.toThrow();
  });

  it('dizine açık, kanonik /urunlerimiz', async () => {
    const meta = await generateMetadata({ params });
    expect(meta.title).toBe(T.title);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(String(meta.alternates?.canonical)).toMatch(/\/urunlerimiz$/);
  });
});

describe('SiteFooter', () => {
  it('Ürünlerimiz bağlantısı', async () => {
    renderWithProviders(await SiteFooter());
    const link = screen.getByRole('link', { name: tr.footer.products });
    expect(link.getAttribute('href')).toContain(PRODUCTS_PATH);
  });
});
