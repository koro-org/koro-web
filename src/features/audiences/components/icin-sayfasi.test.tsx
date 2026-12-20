// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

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

const { default: Page } = await import('@/app/[locale]/(public)/universiteler-icin/page');
const { resetServerEnvForTests } = await import('@/lib/env');
const { audienceActions } = await import('./icin-sayfasi');
const { UNIVERSITIES_PATH } = await import('@/features/public/paths');

const T = tr.audiences.university;
const params = Promise.resolve({ locale: 'tr' });

afterEach(() => {
  vi.unstubAllEnvs();
  resetServerEnvForTests();
});

async function openPage() {
  return renderWithProviders((await resolveServerTree(await Page({ params }))) as ReactElement);
}

describe('audienceActions (WEB-174)', () => {
  it('üniversite iletişimi ayarlıysa birincil eylem odur, liste ikincil kalır', () => {
    expect(audienceActions('university', 'mailto:uni@koro.example')).toEqual({
      primary: { href: 'mailto:uni@koro.example', key: 'primary' },
      secondary: { href: UNIVERSITIES_PATH, key: 'secondary' },
    });
  });

  it('ayar yoksa iletişim eylemi yok; üniversite listesi birincil olur', () => {
    expect(audienceActions('university', undefined)).toEqual({
      primary: { href: UNIVERSITIES_PATH, key: 'secondary' },
    });
  });

  it('kulüp ve şirket sayfaları ayardan etkilenmez', () => {
    for (const audience of ['club', 'company'] as const) {
      expect(audienceActions(audience, undefined)).toEqual(
        audienceActions(audience, 'mailto:uni@koro.example'),
      );
      expect(audienceActions(audience, undefined).secondary).toBeDefined();
    }
  });
});

describe('/universiteler-icin sayfası (WEB-174)', () => {
  it('KORO_UNIVERSITY_CONTACT yoksa "İletişime geç" hiç görünmez; sayfa listeye yönlendirir', async () => {
    vi.stubEnv('KORO_UNIVERSITY_CONTACT', '');
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: T.heading })).toBeTruthy();
    expect(screen.queryByRole('link', { name: T.primary })).toBeNull();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    const links = screen.getAllByRole('link', { name: T.secondary });
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute('href')).toBe(UNIVERSITIES_PATH);
  });

  it('ayarlıysa iletişim düğmesi o adrese gider (çıplak e-postaya mailto: eklenir)', async () => {
    vi.stubEnv('KORO_UNIVERSITY_CONTACT', 'universiteler@koro.example');
    await openPage();
    expect(screen.getByRole('link', { name: T.primary }).getAttribute('href')).toBe(
      'mailto:universiteler@koro.example',
    );
    expect(screen.getByRole('link', { name: T.secondary }).getAttribute('href')).toBe(
      UNIVERSITIES_PATH,
    );
  });

  it('https: adresi de kabul edilir, dış bağlantı olarak çizilir', async () => {
    vi.stubEnv('KORO_UNIVERSITY_CONTACT', 'https://koro.example/universiteler');
    await openPage();
    expect(screen.getByRole('link', { name: T.primary }).getAttribute('href')).toBe(
      'https://koro.example/universiteler',
    );
  });
});
