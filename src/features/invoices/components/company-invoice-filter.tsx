import { useTranslations } from 'next-intl';

import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { fieldClasses } from '@/components/ui/field';
import { STATUS_PARAM } from '@/features/org/list';
import { cn } from '@/lib/utils';

import {
  DIRECTION_PARAM,
  INVOICE_DIRECTIONS,
  INVOICE_KINDS,
  INVOICE_STATUSES,
  KIND_PARAM,
} from '../model';

const selectClassName = cn(
  fieldClasses.control,
  'w-auto max-w-full rounded-[10px] pr-8 font-medium',
);

/**
 * Faturaların süzgeci (koro-design `finans.html` `p1-filtre`; WEB-114): yön, tür, durum seçicileri. Bilinçli GET
 * süzgeci (sunucu bileşeni, JS'siz çalışır; `architecture.test.ts` izin listesi): değerler Go'nun enum değerleri
 * (kişisel veri yok). JS açıkken seçim formu hemen gönderir; JS'siz gizli "Uygula" odakla görünür.
 */
export function CompanyInvoiceFilter({
  direction,
  kind,
  status,
}: {
  direction?: string;
  kind?: string;
  status?: string;
}) {
  const t = useTranslations('company.finance');
  const tInv = useTranslations('invoices');
  const label = (group: 'directions' | 'kinds' | 'statuses', value: string) =>
    t.has(`${group}.${value}` as never)
      ? t(`${group}.${value}` as never)
      : tInv(`${group}.${value}` as never);
  const selects = [
    {
      id: 'fatura-yon',
      name: DIRECTION_PARAM,
      label: t('filters.direction'),
      all: t('filters.allDirections'),
      value: direction,
      options: INVOICE_DIRECTIONS.map((v) => ({ value: v, label: label('directions', v) })),
    },
    {
      id: 'fatura-tur',
      name: KIND_PARAM,
      label: t('filters.kind'),
      all: t('filters.allKinds'),
      value: kind,
      options: INVOICE_KINDS.map((v) => ({ value: v, label: label('kinds', v) })),
    },
    {
      id: 'fatura-durum',
      name: STATUS_PARAM,
      label: t('filters.status'),
      all: t('filters.allStatuses'),
      value: status,
      options: INVOICE_STATUSES.map((v) => ({ value: v, label: label('statuses', v) })),
    },
  ];
  return (
    <form
      key={`${direction ?? ''}|${kind ?? ''}|${status ?? ''}`}
      method="get"
      aria-label={t('filters.label')}
      className="flex flex-wrap items-center gap-3"
    >
      <FilterAutoSubmit />
      {selects.map((s) => (
        <span key={s.id} className="contents">
          <label htmlFor={s.id} className="sr-only">
            {s.label}
          </label>
          <select
            id={s.id}
            name={s.name}
            defaultValue={s.value ?? ''}
            data-auto-submit=""
            className={selectClassName}
          >
            <option value="">{s.all}</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </span>
      ))}
      <button
        type="submit"
        className="sr-only rounded-full px-4 font-semibold focus:not-sr-only focus:min-h-9 focus:bg-secondary"
      >
        {t('filters.apply')}
      </button>
    </form>
  );
}
