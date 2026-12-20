import { SearchIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { EVENTS_PATH } from '@/features/public/paths';
import { SEARCH_MIN_LENGTH, SEARCH_PARAM } from '@/features/public/list-filters';
import { getPathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { cn } from '@/lib/utils';

import { aramaGirdisiClass, aramaGonderClass, aramaSimgesiClass } from './arama-alani';

/**
 * 404 kutusunun arama alanı (koro-design B33 `koro-hata-sayfa__ara`, `koro-girdi--arama`): en çok 420 px, hap biçimli
 * 48 px girdi. Üst çubuğun aramasıyla aynı JS'siz GET süzgeci (`/etkinlikler?ara=…`; `architecture.test.ts` izin
 * listesi); büyüteç süs, Enter gönderir (`arama-alani.ts`). Kişisel veri değil.
 */
export async function HataAramasi() {
  const [t, locale] = await Promise.all([getTranslations('site.search'), getLocale()]);
  return (
    <form
      method="get"
      action={getPathname({ href: EVENTS_PATH, locale: locale as Locale })}
      role="search"
      aria-label={t('label')}
      className="relative mb-1 w-full max-w-105"
    >
      <label htmlFor="hata-ara" className="sr-only">
        {t('label')}
      </label>
      <input
        id="hata-ara"
        type="search"
        name={SEARCH_PARAM}
        placeholder={t('placeholder')}
        minLength={SEARCH_MIN_LENGTH}
        maxLength={listEventsQueryQMax}
        autoComplete="off"
        className={cn(
          'h-12 w-full rounded-full border-[1.5px] border-input bg-card pr-4 pl-13 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-search-cancel-button]:hidden',
          aramaGirdisiClass,
        )}
      />
      <SearchIcon aria-hidden="true" className={cn(aramaSimgesiClass, 'left-4.5')} />
      <button type="submit" className={aramaGonderClass}>
        {t('submit')}
      </button>
    </form>
  );
}
