// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DisclosureView } from './view';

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

const { default: Page, generateMetadata } = await import('@/app/[locale]/(public)/guvenlik/page');
const { default: sitemap } = await import('@/app/sitemap');
const { SiteFooter } = await import('@/components/shell/site-footer');
const { resetServerEnvForTests } = await import('@/lib/env');
const { SECURITY_POLICY_PATH } = await import('@/lib/security-txt');
const { DISCLOSURE_PATH, disclosureView } = await import('./view');

const T = tr.disclosure;
const params = Promise.resolve({ locale: 'tr' });

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

function stubContact(contact: string, policy = '') {
  vi.stubEnv('KORO_SECURITY_CONTACT', contact);
  vi.stubEnv('KORO_SECURITY_POLICY_URL', policy);
}

/** Sayfa async sunucu bileşeni (`DisclosurePage`) döndürür; test onu da çözüp çizer. */
async function openPage() {
  const el = (await Page({ params })) as ReactElement<{ view: DisclosureView }>;
  const render = el.type as (props: { view: DisclosureView }) => Promise<ReactElement>;
  return renderWithProviders((await resolveServerTree(await render(el.props))) as ReactElement);
}

describe('disclosureView', () => {
  it('ayar yoksa iletişim ve politika tanımsız', () => {
    expect(
      disclosureView({ KORO_SECURITY_CONTACT: undefined, KORO_SECURITY_POLICY_URL: undefined }),
    ).toEqual({ contact: undefined, policyUrl: undefined });
  });

  it('mailto: e-posta olur, etiket öneksiz adres; https adresi olduğu gibi', () => {
    expect(
      disclosureView({
        KORO_SECURITY_CONTACT: 'mailto:guvenlik@koro.example',
        KORO_SECURITY_POLICY_URL: undefined,
      }).contact,
    ).toEqual({
      kind: 'email',
      href: 'mailto:guvenlik@koro.example',
      label: 'guvenlik@koro.example',
    });
    expect(
      disclosureView({
        KORO_SECURITY_CONTACT: 'https://koro.example/bildir',
        KORO_SECURITY_POLICY_URL: undefined,
      }).contact,
    ).toEqual({
      kind: 'url',
      href: 'https://koro.example/bildir',
      label: 'https://koro.example/bildir',
    });
  });

  it('yol security.txt Policy yoluyla aynı', () => {
    expect(DISCLOSURE_PATH).toBe('/guvenlik');
    expect(DISCLOSURE_PATH).toBe(SECURITY_POLICY_PATH);
  });
});

describe('/guvenlik', () => {
  it('iletişim ayarı yokken "henüz yayımlanmadı"; kural bölümleri ve içindekiler yok', async () => {
    stubContact('');
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: tr.legal.nav.security })).toBeTruthy();
    expect(screen.getByText(tr.legal.notPublished)).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.queryByRole('navigation', { name: tr.legal.toc })).toBeNull();
    const nav = screen.getByRole('navigation', { name: tr.legal.nav.label });
    expect(
      within(nav).getByRole('link', { name: tr.legal.nav.security }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('çıplak e-posta ayarı mailto: bağlantısı olur; bildirme, kapsam, süre ve güvenli liman bölümleri', async () => {
    stubContact('guvenlik@koro.example');
    await openPage();
    const link = screen.getByRole('link', { name: 'guvenlik@koro.example' });
    expect(link.getAttribute('href')).toBe('mailto:guvenlik@koro.example');
    expect(screen.getByRole('region', { name: T.report.title }).textContent).toContain(
      T.report.email,
    );
    for (const name of [T.report.title, T.scope.title, T.response.title, T.safeHarbor.title]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy();
    }
    expect(screen.getByText(T.response.acknowledge)).toBeTruthy();
    expect(screen.getByText(T.safeHarbor.rules.stopOnData)).toBeTruthy();
    expect(screen.getByText(T.scope.out.dos)).toBeTruthy();
    expect(screen.queryByText(tr.legal.notPublished)).toBeNull();
    // İçindekiler (S1 B29): Kapsam · Nasıl bildirirsin · Bizden beklentin · Güvenli liman.
    const toc = screen.getByRole('navigation', { name: tr.legal.toc });
    expect(
      within(toc)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([T.scope.title, T.report.title, T.response.title, T.safeHarbor.title]);
    expect(screen.queryByRole('link', { name: T.report.policy })).toBeNull();
  });

  it('https iletişim adresi ve dış politika: noopener noreferrer bağlantılar', async () => {
    stubContact('https://koro.example/bildir', 'https://policy.example/koro');
    await openPage();
    const report = screen.getByRole('region', { name: T.report.title });
    expect(report.textContent).toContain(T.report.form);
    const contact = within(report).getByRole('link', { name: 'https://koro.example/bildir' });
    expect(contact.getAttribute('rel')).toBe('noopener noreferrer');
    const policy = within(report).getByRole('link', { name: T.report.policy });
    expect(policy.getAttribute('href')).toBe('https://policy.example/koro');
    expect(policy.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('http iletişim adresi env doğrulamasında reddedilir (yanlış kanal yayımlanmaz)', async () => {
    stubContact('http://koro.example/bildir');
    await expect(openPage()).rejects.toThrow();
  });

  it('iletişim varken dizine açık, kanonik /guvenlik', async () => {
    stubContact('guvenlik@koro.example');
    const meta = await generateMetadata({ params });
    expect(meta.title).toBe(T.title);
    expect(meta.description).toBe(T.description);
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(String(meta.alternates?.canonical)).toMatch(/\/guvenlik$/);
  });

  it('iletişim yokken noindex', async () => {
    stubContact('');
    const meta = await generateMetadata({ params });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });
});

describe('site haritası', () => {
  it('iletişim varken /guvenlik girer, yokken girmez', async () => {
    stubContact('guvenlik@koro.example');
    expect((await sitemap()).some((e) => e.url.endsWith('/guvenlik'))).toBe(true);
    vi.unstubAllEnvs();
    resetServerEnvForTests();
    stubContact('');
    expect((await sitemap()).some((e) => e.url.endsWith('/guvenlik'))).toBe(false);
  });
});

describe('SiteFooter', () => {
  it('güvenlik açığı bildirimi bağlantısı', async () => {
    renderWithProviders(await SiteFooter());
    const link = screen.getByRole('link', { name: tr.footer.security });
    expect(link.getAttribute('href')).toContain(DISCLOSURE_PATH);
  });
});
