import { useTranslations } from 'next-intl';

import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { panelEtiketClassName, panelSecimClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

import {
  ASSIGNEE_KEYS,
  ASSIGNEE_PARAM,
  DUE_KEYS,
  DUE_PARAM,
  hasPipelineFilters,
  PIPELINE_STAGES,
  type PipelineFilters,
  type PipelineView,
  SORT_KEYS,
  SORT_PARAM,
  STAGE_PARAM,
} from '../model';

/**
 * Takip süzgeci (WEB-187; tasarım §6.3): Sorumlu (Herkes · Benim · Sahipsiz), Sonraki adım (Gecikmiş · Bugün · Bu
 * hafta); listede ek olarak Aşama ve Sıralama. Bilinçli GET süzgeci (sunucu bileşeni, JS'siz çalışır; seçince hemen
 * uygulanır): değerler kod, kişisel veri yok (`architecture.test.ts` izin listesi). Görünüm gizli alanla korunur.
 */
export function PipelineFilter({
  view,
  filters,
  keep,
  clearHref,
}: {
  view: PipelineView;
  filters: PipelineFilters;
  keep: Record<string, string>;
  clearHref: { pathname: string; query: Record<string, string> };
}) {
  const t = useTranslations('company.pipeline');
  const select = (
    id: string,
    name: string,
    label: string,
    value: string | undefined,
    all: string,
    options: readonly { value: string; label: string }[],
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={panelEtiketClassName}>
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={value ?? ''}
        data-auto-submit=""
        className={panelSecimClassName}
      >
        {all ? <option value="">{all}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <form
      key={JSON.stringify(filters)}
      method="get"
      role="search"
      aria-label={t('filter.label')}
      className="flex min-w-0 flex-wrap items-end gap-x-3 gap-y-2"
    >
      <FilterAutoSubmit dropEmpty />
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {select(
        'takip-sorumlu',
        ASSIGNEE_PARAM,
        t('filter.assignee'),
        filters.assignee,
        t('filter.everyone'),
        ASSIGNEE_KEYS.map((value) => ({ value, label: t(`filter.assignees.${value}`) })),
      )}
      {select(
        'takip-adim',
        DUE_PARAM,
        t('filter.due'),
        filters.due,
        t('filter.anyDue'),
        DUE_KEYS.map((value) => ({ value, label: t(`filter.dues.${value}`) })),
      )}
      {view === 'liste'
        ? select(
            'takip-asama',
            STAGE_PARAM,
            t('filter.stage'),
            filters.stage,
            t('filter.allStages'),
            PIPELINE_STAGES.map((value) => ({ value, label: t(`stages.${value}`) })),
          )
        : null}
      {view === 'liste'
        ? select(
            'takip-sira',
            SORT_PARAM,
            t('filter.sort'),
            filters.sort ?? 'son-hareket',
            '',
            SORT_KEYS.map((value) => ({ value, label: t(`filter.sorts.${value}`) })),
          )
        : null}
      <button type="submit" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
        {t('filter.apply')}
      </button>
      {hasPipelineFilters(filters) ? (
        <Link href={clearHref} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          {t('filter.clear')}
        </Link>
      ) : null}
    </form>
  );
}
