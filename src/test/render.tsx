import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';

afterEach(() => cleanup());

/** Bileşeni uygulamadaki istemci sağlayıcılarıyla (next-intl, TanStack Query; yeniden deneme yok) çizer; sorgu istemcisi `client`. */
export function renderWithProviders(
  ui: ReactElement,
  { locale = 'tr' }: { locale?: 'tr' | 'en' } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const result = render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'tr' ? tr : en}
      timeZone="Europe/Istanbul"
    >
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return { ...result, client };
}
