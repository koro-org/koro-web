import 'server-only';

import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { NoticeBody } from '@/features/consent/notice-body';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale, type LocaleParams } from '@/i18n/server';

import { noticeOutline } from '../outline';
import { LEGAL_PATHS, type LegalKind, readAudience } from '../paths';
import { loadCurrentNotice } from '../server/load';
import { HukukiBasi, MetinDuzen, MetinHatasi, MetinYayimlanmadi } from './metin-duzen';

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

/** Bölüm çapalarının öneki (sayfada tek metin; kimlik `bolum-1` …). */
const ANCHOR_PREFIX = 'bolum';

/**
 * Herkese açık aydınlatma metni ve kullanım koşulları (WEB-073, E-4; görünüm koro-design S1 B29, WEB-112): başlık
 * (`h1` menü adı) + hukuki menü, içindekiler (metnin en üst düzey başlıkları) solda, metin sütununda yayımlanan metnin
 * kendi başlığı (`title`; koro-design#3 A15, WEB-125), "Sürüm · Yürürlük" ve gövde. Metnin
 * tek kaynağı Go'nun yayımlı sürümüdür (Q-46: hukukçu onayından sonra yayımlanır); yoksa "Bu metin henüz
 * yayımlanmadı.", okunamazsa "Metin yüklenemedi." + Tekrar dene.
 */
export async function legalPage(props: LegalPageProps, kind: LegalKind) {
  const { locale, current } = await open(props, kind);
  const [t, format] = await Promise.all([getTranslations('legal'), getFormatter()]);
  if (current.state !== 'published') {
    return (
      <main id="main" className="pb-14">
        <HukukiBasi current={kind} />
        {current.state === 'none' ? (
          <MetinYayimlanmadi />
        ) : (
          <MetinHatasi path={LEGAL_PATHS[kind]} />
        )}
      </main>
    );
  }
  const { notice } = current;
  const outline = noticeOutline(notice.body_md, ANCHOR_PREFIX);
  return (
    <main id="main" className="pb-14">
      <HukukiBasi current={kind} />
      <MetinDuzen toc={outline?.items ?? []}>
        {notice.title ? (
          <p className="text-xl leading-[26px] font-bold tracking-[-0.02em]">{notice.title}</p>
        ) : null}
        <p className="text-muted-foreground">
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
          <p className="text-muted-foreground">{t('otherLanguage')}</p>
        )}
        <NoticeBody notice={notice} {...(outline ? { anchors: { lines: outline.lines } } : {})} />
      </MetinDuzen>
    </main>
  );
}
