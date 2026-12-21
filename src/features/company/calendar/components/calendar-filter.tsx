import { SlidersHorizontalIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { panelEtiketClassName, panelSecimClassName } from '@/components/koro/panel/sayfa';
import { SuzgecMetinGonder } from '@/components/koro/suzgec-gonder';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { PIPELINE_STAGES, STAGE_PARAM } from '@/features/company/pipeline/model';
import { EVENT_CATEGORIES, EVENT_FORMATS } from '@/features/events/filters';
import {
  CATEGORY_PARAM,
  CITY_PARAM,
  CLUB_PARAM,
  FORMAT_PARAM,
  SEARCH_MIN_LENGTH,
  UNIVERSITY_PARAM,
} from '@/features/public/list-filters';
import { Link } from '@/i18n/navigation';
import { listEventsQueryQMax } from '@/lib/api/generated/zod/events/events.zod';
import { listCompanyCalendarQueryCityMax } from '@/lib/api/generated/zod/pipeline/pipeline.zod';
import { cn } from '@/lib/utils';

import { type CalendarFilters, hasFilters, TRACKED_PARAM } from '../model';

const textClassName = cn(
  fieldClasses.control,
  'w-auto max-w-full rounded-[10px] panel:min-h-11 lg:panel:min-h-9',
);

/**
 * Takvimin süzgeci (WEB-186; tasarım §6.2, panelin tek satır süzgeç kalıbı): Üniversite, Kategori (seçince hemen
 * uygulanır), Kulüp adı; "Daha fazla" altında Şehir, Biçim ve takip Aşaması (WEB-188). Bilinçli GET süzgeci (sunucu
 * bileşeni, JS'siz çalışır; `architecture.test.ts` izin listesi): değerler herkese açık etkinlik ölçütleri ve sabit
 * aşama kodlarıdır (kişisel veri yok). Görünüm ve tarih gizli alanla korunur. "Yalnız takiptekiler" (WEB-187) onay
 * kutusu işaretlenince hemen uygulanır; ikisini de Go süzer (`listCompanyCalendar` `tracked`, `stage`).
 */
export function CalendarFilter({
  filters,
  keep,
  clearHref,
  universities,
}: {
  filters: CalendarFilters;
  /** Süzgeç dışında korunacak sorgu (görünüm, tarih). */
  keep: Record<string, string>;
  /** Süzgeçsiz adres (aynı görünüm ve tarih). */
  clearHref: { pathname: string; query: Record<string, string> };
  universities: readonly { value: string; label: string }[];
}) {
  const t = useTranslations('company.calendar.filter');
  const tEvents = useTranslations('events');
  const tStages = useTranslations('company.pipeline.stages');
  const filtered = hasFilters(filters);
  const moreOpen = Boolean(filters.city || filters.format || filters.stage);
  return (
    <form
      key={JSON.stringify(filters)}
      method="get"
      role="search"
      aria-label={t('label')}
      className="flex min-w-0 flex-col gap-3"
    >
      <FilterAutoSubmit dropEmpty />
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        {universities.length > 0 ? (
          <>
            <label htmlFor="takvim-universite" className="sr-only">
              {t('university')}
            </label>
            <select
              id="takvim-universite"
              name={UNIVERSITY_PARAM}
              defaultValue={filters.university_id ?? ''}
              data-auto-submit=""
              className={panelSecimClassName}
            >
              <option value="">{t('allUniversities')}</option>
              {universities.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <label htmlFor="takvim-kategori" className="sr-only">
          {t('category')}
        </label>
        <select
          id="takvim-kategori"
          name={CATEGORY_PARAM}
          defaultValue={filters.category ?? ''}
          data-auto-submit=""
          className={panelSecimClassName}
        >
          <option value="">{t('allCategories')}</option>
          {EVENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {tEvents(`categories.${category}`)}
            </option>
          ))}
        </select>
        <label htmlFor="takvim-kulup" className="sr-only">
          {t('club')}
        </label>
        <input
          id="takvim-kulup"
          type="search"
          name={CLUB_PARAM}
          defaultValue={filters.club ?? ''}
          minLength={SEARCH_MIN_LENGTH}
          maxLength={listEventsQueryQMax}
          placeholder={t('clubPlaceholder')}
          autoComplete="off"
          enterKeyHint="search"
          className={textClassName}
        />
        <div className={cn(fieldClasses.choice, 'items-center')}>
          <input
            id="takvim-takipte"
            type="checkbox"
            name={TRACKED_PARAM}
            value="1"
            defaultChecked={filters.tracked === '1'}
            data-auto-submit=""
            className={fieldClasses.choiceInput}
          />
          <label htmlFor="takvim-takipte" className={fieldClasses.choiceLabel}>
            {t('tracked')}
          </label>
        </div>
        <SuzgecMetinGonder aktif={Boolean(filters.club || filters.city)}>
          {t('apply')}
        </SuzgecMetinGonder>
        {filtered ? (
          <Link href={clearHref} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            {t('clear')}
          </Link>
        ) : null}
      </div>
      <details open={moreOpen} className="min-w-0">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full px-1 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-9 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontalIcon aria-hidden="true" className="size-4 shrink-0" />
          {t('more')}
        </summary>
        <div className="mt-2 flex min-w-0 flex-wrap items-end gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="takvim-sehir" className={panelEtiketClassName}>
              {t('city')}
            </label>
            <input
              id="takvim-sehir"
              type="text"
              name={CITY_PARAM}
              defaultValue={filters.city ?? ''}
              maxLength={listCompanyCalendarQueryCityMax}
              // Görünür yer tutucu yok; boşluk, "alan boş" ölçütünü (`:placeholder-shown`) çalıştırır.
              placeholder=" "
              autoComplete="off"
              className={textClassName}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="takvim-bicim" className={panelEtiketClassName}>
              {t('format')}
            </label>
            <select
              id="takvim-bicim"
              name={FORMAT_PARAM}
              defaultValue={filters.format ?? ''}
              data-auto-submit=""
              className={panelSecimClassName}
            >
              <option value="">{t('allFormats')}</option>
              {EVENT_FORMATS.map((format) => (
                <option key={format} value={format}>
                  {tEvents(`formats.${format}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="takvim-asama" className={panelEtiketClassName}>
              {t('stage')}
            </label>
            <select
              id="takvim-asama"
              name={STAGE_PARAM}
              defaultValue={filters.stage ?? ''}
              data-auto-submit=""
              className={panelSecimClassName}
            >
              <option value="">{t('allStages')}</option>
              {PIPELINE_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {tStages(stage)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </details>
    </form>
  );
}
