import 'server-only';

import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { EmptyState } from '@/components/ui/empty-state';
import { NoticeBody } from '@/features/consent/notice-body';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale, type LocaleParams } from '@/i18n/server';

import { LEGAL_PATHS, type LegalKind, readAudience } from '../paths';
import { loadCurrentNotice } from '../server/load';

export type LegalPageProps = LocaleParams & {
  searchParams: Promise<{ kitle?: string | string[] }>;
};

async function open({ params, searchParams }: LegalPageProps, kind: LegalKind) {
  const locale = await initLocale(params);
  await connection(); // metin istek anında okunur (önbellek yok; `loadCurrentNotice`)
  const audience = readAudience(await searchParams);
  return { locale, current: await loadCurrentNotice(kind, audience, locale) };
}

/** Kanonik adres kitlesiz yoldur; yayımlı metin yokken sayfa dizine girmez ("henüz yok" arama sonucu olmasın). */
export async function legalPageMetadata(props: LegalPageProps, kind: LegalKind): Promise<Metadata> {
  const { locale, current } = await open(props, kind);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: LEGAL_PATHS[kind],
    locale,
    title: t(`legal.${kind}.title`),
    description: t(`legal.${kind}.description`),
    siteName: t('common.appName'),
    indexable: current.state === 'published',
  });
}

/**
 * Herkese açık aydınlatma metni ve kullanım koşulları (WEB-073, E-4). Metnin tek kaynağı Go'nun yayımlı sürümüdür:
 * burada metin yazılı değildir (Q-46: hukukçu onayından sonra yayımlanır), yoksa dürüst boş durum gösterilir.
 */
export async function legalPage(props: LegalPageProps, kind: LegalKind) {
  const { locale, current } = await open(props, kind);
  const [t, format] = await Promise.all([getTranslations('legal'), getFormatter()]);
  if (current.state !== 'published') {
    return (
      <main id="main">
        <h1>{t(`${kind}.title`)}</h1>
        {current.state === 'none' ? (
          <EmptyState title={t(`${kind}.empty`)} description={t('emptyDescription')} />
        ) : (
          <p role="alert">{t('unavailable')}</p>
        )}
      </main>
    );
  }
  const { notice } = current;
  return (
    <main id="main">
      <h1 lang={notice.locale}>{notice.title}</h1>
      <p className="text-sm text-muted-foreground">
        {t('version', { version: notice.version })}
        {notice.published_at ? (
          <>
            {' · '}
            <time dateTime={notice.published_at}>
              {t('effectiveDate', {
                date: format.dateTime(new Date(notice.published_at), { dateStyle: 'long' }),
              })}
            </time>
          </>
        ) : null}
      </p>
      {notice.locale.startsWith(locale) ? null : (
        <p className="text-sm text-muted-foreground">{t('otherLanguage')}</p>
      )}
      <NoticeBody notice={notice} />
    </main>
  );
}
