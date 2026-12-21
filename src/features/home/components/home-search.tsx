import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { aramaHedefiProps } from '@/components/koro/arama-alani';
import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { SEARCH_MIN_LENGTH, SEARCH_PARAM, UNIVERSITY_PARAM } from '@/features/public/list-filters';
import { EVENTS_PATH } from '@/features/public/paths';
import { universityFilterOptions } from '@/features/public/university-filter';
import { getPathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { cn } from '@/lib/utils';

/**
 * Ana sayfanın arama hapı (koro-design S1 `koro-arama-hapi`; AS §4.1, WEB-098 → WEB-109): arama kutusu · üniversite
 * seçici · yuvarlak birincil "Ara" düğmesi (gece temada lavanta + gece yazı, koro-design#3 A1). 640 px üstünde
 * tek hap (gölgeli, ortada ince ayraç; arama kutusu yer tutucuyu kesmeden sığdırır, uzun üniversite adı seçicide
 * kısalır: WEB-195, `e2e/search-fit.spec.ts`), altında kutu ve düğme yan yana, seçici alt satırda. Etkinlik keşfine
 * (`/etkinlikler?ara=…&universite=…`) giden GET formu: sunucu bileşeni, JS'siz çalışır (Enter ya da düğme gönderir), kişisel/gizli alan yok (`architecture.test.ts` GET izin listesi). JS
 * açıkken üniversite seçimi formu hemen gönderir (`FilterAutoSubmit`). Odak halkası alanın kendisinde (WCAG 2.4.7;
 * hap kapsayıcısının kenarına oturur).
 */
export async function HomeSearch({ locale }: { locale: Locale }) {
  const [t, tEvents, universities] = await Promise.all([
    getTranslations('public.filters'),
    getTranslations('events'),
    universityFilterOptions(locale),
  ]);
  const box =
    'relative flex min-h-13 items-center rounded-full border-[1.5px] border-input bg-card sm:min-h-12 sm:border-0 sm:bg-transparent';
  return (
    <form
      method="get"
      action={getPathname({ href: EVENTS_PATH, locale })}
      role="search"
      aria-label={t('searchEvents')}
      className={cn(
        'mb-0 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-3',
        'sm:max-w-160 sm:grid-cols-[minmax(17rem,1fr)_minmax(0,auto)_auto] sm:items-center sm:gap-0 sm:rounded-full sm:border-[1.5px] sm:border-input sm:bg-card sm:p-1.5 sm:shadow-card',
      )}
    >
      <FilterAutoSubmit />
      <div className={cn(box, 'col-start-1 row-start-1')}>
        <label htmlFor="ana-sayfa-ara" className="sr-only">
          {tEvents('searchLabel')}
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute left-4.5 size-5 text-foreground sm:left-4"
        />
        <input
          id="ana-sayfa-ara"
          {...aramaHedefiProps}
          type="search"
          name={SEARCH_PARAM}
          minLength={SEARCH_MIN_LENGTH}
          maxLength={listEventsQueryQMax}
          placeholder={tEvents('searchLabel')}
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 w-full min-w-0 rounded-full border-0 bg-transparent pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring sm:pl-11.5 sm:text-[17px] [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      {universities.length > 0 ? (
        <div
          className={cn(
            box,
            'col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:mr-1.5 sm:before:absolute sm:before:inset-y-2.5 sm:before:left-0 sm:before:w-[1.5px] sm:before:bg-border sm:before:content-[""]',
          )}
        >
          <label htmlFor="ana-sayfa-universite" className="sr-only">
            {t('university')}
          </label>
          <select
            id="ana-sayfa-universite"
            name={UNIVERSITY_PARAM}
            defaultValue=""
            data-auto-submit=""
            className="h-12 w-full cursor-pointer appearance-none rounded-full border-0 bg-transparent pr-11 pl-5 text-base font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring truncate sm:min-w-54 sm:text-[17px]"
          >
            <option value="">{t('allUniversities')}</option>
            {universities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon
            aria-hidden="true"
            className="pointer-events-none absolute right-4.5 size-4.5 text-foreground"
          />
        </div>
      ) : null}
      <button
        type="submit"
        aria-label={t('submit')}
        className="inline-flex size-13 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90 col-start-2 row-start-1 sm:col-start-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:size-5.5"
      >
        <SearchIcon aria-hidden="true" />
      </button>
    </form>
  );
}
