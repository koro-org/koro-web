import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { BotPage } from '@/features/bot/components/bot-page';
import { BOT_PATH, botView } from '@/features/bot/view';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // env (site adresi) istek anında; build'de çalışma zamanı env'i yok
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: BOT_PATH,
    locale,
    title: t('bot.title'),
    description: t('bot.description'),
    siteName: t('common.appName'),
  });
}

/**
 * KoroBot bilgi sayfası (WEB-092, Q-68). Alan adı ve iletişim adresi istek anında ayardan (tek imaj, çok ortam;
 * `/guvenlik` kalıbı, WEB-079).
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  await connection();
  return <BotPage view={botView(serverEnv())} />;
}
