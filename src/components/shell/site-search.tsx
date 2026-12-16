import { SearchIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { EVENTS_PATH } from '@/features/public/paths';
import { SEARCH_MIN_LENGTH, SEARCH_PARAM } from '@/features/public/list-filters';
import { getPathname, Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { cn } from '@/lib/utils';

import { siteIconButtonClass } from './site-styles';

/**
 * Üst çubuğun arama kutusu (koro-design S1 `koro-ust-cubuk__arama`, WEB-107): yalnız oturumsuz çubukta ve geniş
 * ekranda (≥ 1024 px); vitrinli sayfada (`data-koro-vitrin`, ana sayfa) arama vitrinde olduğu için gizli. JS'siz çalışan
 * GET süzgeci (WEB-051 izin listesi; büyüteç gönder düğmesi, Enter da gönderir): `/etkinlikler?ara=…`, liste sayfasının
 * parametresiyle aynı. Kişisel veri değil.
 */
export async function SiteSearch() {
  const [t, locale] = await Promise.all([getTranslations('site.search'), getLocale()]);
  const action = getPathname({ href: EVENTS_PATH, locale: locale as Locale });
  return (
    <form
      method="get"
      action={action}
      role="search"
      aria-label={t('label')}
      className="relative ml-auto hidden max-w-90 flex-[1_1_280px] lg:block lg:[body:has([data-koro-vitrin])_&]:hidden"
    >
      <label htmlFor="site-search" className="sr-only">
        {t('label')}
      </label>
      <input
        id="site-search"
        type="search"
        name={SEARCH_PARAM}
        placeholder={t('placeholder')}
        minLength={SEARCH_MIN_LENGTH}
        maxLength={listEventsQueryQMax}
        autoComplete="off"
        className="h-12 w-full rounded-full border-[1.5px] border-input bg-card pr-4 pl-13 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-search-cancel-button]:hidden"
      />
      {/* Büyüteç gönder düğmesidir (JS'siz GET süzgeci kuralı: görünür gönder düğmesi; Enter da gönderir). */}
      <button
        type="submit"
        aria-label={t('submit')}
        className="absolute top-0.5 left-1.5 inline-flex size-11 items-center justify-center rounded-full text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <SearchIcon aria-hidden="true" className="size-5" />
      </button>
    </form>
  );
}

/**
 * Üst çubuğun "Ara" düğmesi (koro-design `koro-ust-cubuk__ara-dugme`): etkinlik listesine gider (listenin kendi arama
 * alanı orada). Oturumlu çubukta her genişlikte; oturumsuzda 1024 px altında ve vitrinli sayfada (arama kutusunun yerine).
 */
export async function SiteSearchButton({ signedIn }: { signedIn: boolean }) {
  const t = await getTranslations('site.search');
  return (
    <Link
      href={EVENTS_PATH}
      aria-label={t('submit')}
      className={cn(
        siteIconButtonClass,
        !signedIn && 'lg:hidden lg:[body:has([data-koro-vitrin])_&]:inline-flex',
      )}
    >
      <SearchIcon aria-hidden="true" />
    </Link>
  );
}
