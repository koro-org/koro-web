import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers';
import { SkipLink } from '@/components/shell/skip-link';
import { SiteFooter } from '@/components/site-footer';
import { Toaster } from '@/components/ui/toast';
import { TermsPromptProvider } from '@/features/consent/terms-prompt';
import { APPLE_TOUCH_ICON_PATH, manifestPath, pwaPath } from '@/features/pwa/files';
import { ServiceWorkerRegistration } from '@/features/pwa/registration';
import { PWA_COLORS } from '@/features/pwa/theme';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { routing } from '@/i18n/routing';
import { serverEnv } from '@/lib/env';

import { lexendDeca } from '../fonts';
import '../globals.css';

/**
 * CSP nonce'u (proxy.ts) yalnız istek anında render edilen HTML'e eklenebilir; prerender edilmiş statik shell'deki
 * script'lerde nonce olmaz ve `'strict-dynamic'` politikası onları engeller. Bu yüzden HTML sayfaları bilerek
 * istek başına render edilir (`connection()`), statik shell doğrulaması kapalıdır (`instant = false`).
 * Önbellek veri katmanında kalır: public veri "use cache" + cacheTag (Go yayın webhook'u geçersiz kılar).
 * Statik HTML + hash/SRI tabanlı CSP ileride değerlendirilebilir (Next `experimental.sri`).
 * `TermsPromptProvider`: Go `consent.terms_acceptance_required` derse koşul kabul diyaloğu (WEB-009); public sayfa
 * eylemleri ve paneller de yazma yaptığı için kökte. `SiteFooter`: her sayfada Ürünlerimiz bağlantısı (WEB-045).
 * Stil (WEB-048): tema token'ları `globals.css`; "İçeriğe geç" (`SkipLink`) her sayfanın `<main id="main">`'ine atlar
 * (istemci geçişinde gizli tutulan önceki sayfanın `main`'ine değil, görünür olana; WEB-087), altbilgi sayfa kısa olsa
 * da en altta (esnek sütun).
 * PWA (WEB-057): dilin manifesti, simgeler, tema rengi (açık/koyu) ve service worker kaydı (`features/pwa`).
 * Yazı tipi (WEB-093): Lexend Deca `next/font/local` (`app/fonts`); `--font-lexend-deca` `<html>`'de. Kısa bildirim
 * alanı `Toaster` (`toast()`; yalnız istemcide çizilir, CSP).
 */
export const instant = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  const t = await getTranslations({ locale, namespace: 'common' });
  return {
    title: { default: t('appName'), template: `%s · ${t('appName')}` },
    manifest: manifestPath(locale),
    icons: { icon: pwaPath('icon-192.png'), apple: APPLE_TOUCH_ICON_PATH },
    appleWebApp: { capable: true, title: t('appName'), statusBarStyle: 'default' },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: PWA_COLORS.light.theme },
    { media: '(prefers-color-scheme: dark)', color: PWA_COLORS.dark.theme },
  ],
};

export default async function LocaleLayout({
  children,
  params,
}: LocaleParams & { children: ReactNode }) {
  const locale = await initLocale(params);
  await connection();
  const t = await getTranslations({ locale, namespace: 'common' });
  return (
    <html lang={locale} className={lexendDeca.variable}>
      <body className="flex min-h-dvh flex-col antialiased">
        <SkipLink className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          {t('skipToContent')}
        </SkipLink>
        <NextIntlClientProvider>
          <Providers>
            <div className="flex-1">
              <TermsPromptProvider>{children}</TermsPromptProvider>
            </div>
            <SiteFooter />
            <Toaster />
          </Providers>
          <ServiceWorkerRegistration enabled={serverEnv().KORO_SERVICE_WORKER} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
