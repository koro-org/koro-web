import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { routing } from '@/i18n/routing';

/**
 * CSP nonce'u (proxy.ts) yalnız istek anında render edilen HTML'e eklenebilir; prerender edilmiş statik shell'deki
 * script'lerde nonce olmaz ve `'strict-dynamic'` politikası onları engeller. Bu yüzden HTML sayfaları bilerek
 * istek başına render edilir (`connection()`), statik shell doğrulaması kapalıdır (`instant = false`).
 * Önbellek veri katmanında kalır: public veri "use cache" + cacheTag (Go yayın webhook'u geçersiz kılar).
 * Statik HTML + hash/SRI tabanlı CSP ileride değerlendirilebilir (Next `experimental.sri`).
 */
export const instant = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  const t = await getTranslations({ locale, namespace: 'common' });
  return { title: { default: t('appName'), template: `%s · ${t('appName')}` } };
}

export default async function LocaleLayout({
  children,
  params,
}: LocaleParams & { children: ReactNode }) {
  const locale = await initLocale(params);
  await connection();
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
