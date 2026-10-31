import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers';
import { SiteFooter } from '@/components/site-footer';
import { TermsPromptProvider } from '@/features/consent/terms-prompt';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { routing } from '@/i18n/routing';

import '../globals.css';

/**
 * CSP nonce'u (proxy.ts) yalnız istek anında render edilen HTML'e eklenebilir; prerender edilmiş statik shell'deki
 * script'lerde nonce olmaz ve `'strict-dynamic'` politikası onları engeller. Bu yüzden HTML sayfaları bilerek
 * istek başına render edilir (`connection()`), statik shell doğrulaması kapalıdır (`instant = false`).
 * Önbellek veri katmanında kalır: public veri "use cache" + cacheTag (Go yayın webhook'u geçersiz kılar).
 * Statik HTML + hash/SRI tabanlı CSP ileride değerlendirilebilir (Next `experimental.sri`).
 * `TermsPromptProvider`: Go `consent.terms_acceptance_required` derse koşul kabul diyaloğu (WEB-009); public sayfa
 * eylemleri ve paneller de yazma yaptığı için kökte. `SiteFooter`: her sayfada Ürünlerimiz bağlantısı (WEB-045).
 * Stil (WEB-048): tema token'ları `globals.css`; "İçeriğe geç" bağlantısı her sayfanın `<main id="main">`'ine atlar,
 * altbilgi sayfa kısa olsa da en altta (esnek sütun).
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
  const t = await getTranslations({ locale, namespace: 'common' });
  return (
    <html lang={locale}>
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          {t('skipToContent')}
        </a>
        <NextIntlClientProvider>
          <Providers>
            <div className="flex-1">
              <TermsPromptProvider>{children}</TermsPromptProvider>
            </div>
            <SiteFooter />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
