import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers';
import { ScreenOutlet } from '@/components/shell/screen-outlet';
import { SkipLink } from '@/components/shell/skip-link';
import { Toaster } from '@/components/ui/toast';
import { TermsPromptProvider } from '@/features/consent/terms-prompt';
import { APPLE_TOUCH_ICON_PATH, manifestPath, pwaPath, SITE_ICON_FILE } from '@/features/pwa/files';
import { ServiceWorkerRegistration } from '@/features/pwa/registration';
import { readThemeChoice } from '@/features/theme/server';
import { themeAttribute } from '@/features/theme/theme';
import { ThemeProvider } from '@/features/theme/theme-provider';
import { pickMessages, SITE_CLIENT_NAMESPACES } from '@/i18n/client-messages';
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
 * eylemleri ve paneller de yazma yaptığı için kökte. Üst çubuk, altbilgi ve alt çubuk grup layout'larında (WEB-094:
 * ana site, kimlik ve paneller ayrı kabuk); kök yalnız esnek sütun verir, kabuk içeriğini `flex-1` ile uzatır.
 * Stil (WEB-048): tema token'ları `globals.css`; "İçeriğe geç" (`SkipLink`) her sayfanın `<main id="main">`'ine atlar
 * (istemci geçişinde gizli tutulan önceki sayfanın `main`'ine değil, görünür olana; WEB-087).
 * PWA (WEB-057): dilin manifesti, simgeler, tema rengi (açık/koyu) ve service worker kaydı (`features/pwa`).
 * Yazı tipi (WEB-093): Lexend Deca `next/font/local` (`app/fonts`); `--font-lexend-deca` `<html>`'de. Kısa bildirim
 * alanı `Toaster` (`toast()`; yalnız istemcide çizilir, CSP).
 * Çeviri (WEB-211): tarayıcıya yalnız genel sitenin istemci metinleri gider (`i18n/client-messages.ts`); `(app)`, `(org)`
 * ve `(admin)` düzenleri kendi metinlerini `PanelMessages` ile sağlar.
 * Tamamlanamayan çıkış (WEB-223): `ScreenOutlet` bütün sayfanın yerine durum ekranını koyar.
 * Tema (WEB-183): `koro_tema` çerezindeki tercih sunucuda `<html data-theme>`'e basılır (ilk boyamada doğru tema,
 * betik yok); `ThemeProvider` seçiciyi ve `<meta name="theme-color">`'ı (`viewport.themeColor` yerine) yönetir.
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
    icons: { icon: pwaPath(SITE_ICON_FILE), apple: APPLE_TOUCH_ICON_PATH },
    appleWebApp: { capable: true, title: t('appName'), statusBarStyle: 'default' },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: LocaleParams & { children: ReactNode }) {
  const locale = await initLocale(params);
  await connection();
  const [t, theme, messages] = await Promise.all([
    getTranslations({ locale, namespace: 'common' }),
    readThemeChoice(),
    getMessages(),
  ]);
  return (
    <html lang={locale} className={lexendDeca.variable} data-theme={themeAttribute(theme)}>
      <body className="flex min-h-dvh flex-col antialiased">
        <SkipLink className="sr-only z-50 rounded-full bg-koro-gece px-4 py-3 font-semibold text-koro-gece-ustu no-underline focus:not-sr-only focus:fixed focus:top-3 focus:left-4">
          {t('skipToContent')}
        </SkipLink>
        <NextIntlClientProvider messages={pickMessages(messages, SITE_CLIENT_NAMESPACES)}>
          <ThemeProvider initial={theme}>
            <Providers>
              <div className="flex flex-1 flex-col">
                <ScreenOutlet>
                  <TermsPromptProvider>{children}</TermsPromptProvider>
                </ScreenOutlet>
              </div>
              <Toaster />
            </Providers>
          </ThemeProvider>
          <ServiceWorkerRegistration enabled={serverEnv().KORO_SERVICE_WORKER} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
