import { SearchIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { fieldClasses } from '@/components/ui/field';
import { SEARCH_MIN_LENGTH, SEARCH_PARAM, UNIVERSITY_PARAM } from '@/features/public/list-filters';
import { EVENTS_PATH } from '@/features/public/paths';
import { universityFilterOptions } from '@/features/public/university-filter';
import { getPathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { cn } from '@/lib/utils';

/**
 * Ana sayfanın arama kutusu ve üniversite seçicisi (AS §4.1; 07 §8.1 WEB-098 ek kabulü: ilk ekranda düğme yok). Etkinlik
 * keşfine (`/etkinlikler?ara=…&universite=…`) giden GET formu: sunucu bileşeni, JS'siz çalışır (Enter gönderir),
 * kişisel/gizli alan yok (`architecture.test.ts` GET izin listesi). JS açıkken üniversite seçimi formu hemen gönderir
 * (`FilterAutoSubmit`). Gönder düğmesi görünmez; klavyeyle odağa gelince görünür (JS'siz seçici için).
 */
export async function HomeSearch({ locale }: { locale: Locale }) {
  const [t, universities] = await Promise.all([
    getTranslations('public.filters'),
    universityFilterOptions(locale),
  ]);
  const control = cn(fieldClasses.control, 'max-w-none rounded-full');
  return (
    <form
      method="get"
      action={getPathname({ href: EVENTS_PATH, locale })}
      role="search"
      aria-label={t('searchEvents')}
      className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center"
    >
      <FilterAutoSubmit />
      <div className="relative min-w-0 grow">
        <label htmlFor="ana-sayfa-ara" className="sr-only">
          {t('searchEvents')}
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="ana-sayfa-ara"
          type="search"
          name={SEARCH_PARAM}
          minLength={SEARCH_MIN_LENGTH}
          maxLength={listEventsQueryQMax}
          placeholder={t('searchEvents')}
          autoComplete="off"
          enterKeyHint="search"
          className={cn(control, 'pl-12')}
        />
      </div>
      {universities.length > 0 ? (
        <div className="min-w-0 sm:w-72">
          <label htmlFor="ana-sayfa-universite" className="sr-only">
            {t('university')}
          </label>
          <select
            id="ana-sayfa-universite"
            name={UNIVERSITY_PARAM}
            defaultValue=""
            data-auto-submit=""
            className={cn(control, 'w-full font-semibold')}
          >
            <option value="">{t('allUniversities')}</option>
            {universities.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <button
        type="submit"
        className="sr-only rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground focus-visible:not-sr-only focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t('submit')}
      </button>
    </form>
  );
}
