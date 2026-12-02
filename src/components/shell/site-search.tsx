import { SearchIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { EVENTS_PATH } from '@/features/public/paths';
import { SEARCH_MIN_LENGTH, SEARCH_PARAM } from '@/features/public/list-filters';
import { getPathname, Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';

/**
 * Üst çubuğun etkinlik araması (07 §3.1 `[🔍 arama]`, WEB-094): geniş ekranda kutu, dar ekranda simge bağlantısı
 * (etkinlik listesinin kendi arama alanına gider). Kutu JS'siz çalışan GET süzgecidir (WEB-051 izin listesi; büyüteç
 * gönder düğmesidir, Enter da gönderir): `/etkinlikler?ara=…`, liste sayfasının parametresiyle aynı. Kişisel veri değil.
 */
export async function SiteSearch() {
  const [t, locale] = await Promise.all([getTranslations('site.search'), getLocale()]);
  const action = getPathname({ href: EVENTS_PATH, locale: locale as Locale });
  return (
    <>
      <form
        method="get"
        action={action}
        role="search"
        aria-label={t('label')}
        className="relative w-full max-w-72 max-md:hidden"
      >
        <input
          id="site-search"
          type="search"
          name={SEARCH_PARAM}
          aria-label={t('label')}
          placeholder={t('placeholder')}
          minLength={SEARCH_MIN_LENGTH}
          maxLength={listEventsQueryQMax}
          autoComplete="off"
          className="h-11 w-full rounded-full border-[1.5px] border-input bg-background pr-4 pl-11 text-[15px] text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <button
          type="submit"
          aria-label={t('submit')}
          className="absolute top-1/2 left-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <SearchIcon aria-hidden="true" className="size-5" />
        </button>
      </form>
      <Link
        href={EVENTS_PATH}
        aria-label={t('label')}
        className={buttonVariants({ variant: 'ghost', size: 'icon', className: 'md:hidden' })}
      >
        <SearchIcon aria-hidden="true" className="size-5!" />
      </Link>
    </>
  );
}
