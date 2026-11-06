import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { cn } from '@/lib/utils';

import { UNIVERSITY_SEARCH_MAX, UNIVERSITY_SEARCH_MIN, UNIVERSITY_SEARCH_PARAM } from '../view';

/** Üniversite arama kutusu: JS'siz çalışan GET süzgeci (WEB-051 izin listesi); gönderim imleci adresten düşürür. */
export async function UniversitySearch({ q }: { q?: string }) {
  const t = await getTranslations('universities');
  return (
    <form
      method="get"
      role="search"
      aria-label={t('searchLabel')}
      className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end"
    >
      <div className={cn(fieldClasses.root, 'mb-0 grow')}>
        <label htmlFor="university-q" className={fieldClasses.label}>
          {t('searchQuery')}
        </label>
        <input
          id="university-q"
          type="search"
          name={UNIVERSITY_SEARCH_PARAM}
          defaultValue={q ?? ''}
          minLength={UNIVERSITY_SEARCH_MIN}
          maxLength={UNIVERSITY_SEARCH_MAX}
          autoComplete="off"
          className={fieldClasses.control}
        />
      </div>
      <button type="submit" className={buttonVariants()}>
        {t('searchSubmit')}
      </button>
    </form>
  );
}
