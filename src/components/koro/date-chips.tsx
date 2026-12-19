import { useTranslations } from 'next-intl';

import { CipBaglanti, CipGrubu } from './cip';
import { DATE_PARAM, DATE_PRESETS, type DatePreset } from './dates';
import { withParam, type FilterQuery } from './filter-query';

const LABEL_KEYS = {
  bugun: 'today',
  yarin: 'tomorrow',
  'hafta-sonu': 'weekend',
  'bu-hafta': 'thisWeek',
} as const satisfies Record<DatePreset, string>;

/**
 * Tarih çipleri (07 §4.1): Bugün · Yarın · Hafta sonu · Bu hafta. Her çip bağlantıdır: `path` + mevcut filtre sorgusu
 * + `tarih=<çip>`; seçili çip tekrar tıklanınca kalkar. Ana sayfada `path="/etkinlikler"` ve boş sorguyla liste
 * sayfasına götürür; liste sayfasında `FilterBar` içinde mevcut filtreleri korur. Sayfa imleci (`sonraki`) sorguya
 * girmez. Aralığı okuyucu çözer (`datePresetRange`).
 */
export function DateChips({
  path,
  query = {},
  value,
  param = DATE_PARAM,
  presets = DATE_PRESETS,
  label,
  all = false,
  custom = false,
  className,
}: {
  path: string;
  /** Korunacak filtreler (adresteki geçerli değerler); `param` varsa yok sayılır. */
  query?: FilterQuery;
  value?: DatePreset;
  param?: string;
  presets?: readonly DatePreset[];
  /** Grup adı; verilmezse "Tarih". */
  label?: string;
  /** Başta "Tümü" çipi (S1 etkinlik listesi): tarih süzgecini kaldırır, süzgeç yokken seçili. */
  all?: boolean;
  /** Elle seçilen bir gün aralığı varsa "Tümü" seçili değildir. */
  custom?: boolean;
  className?: string;
}) {
  const t = useTranslations('public.filters.dates');
  return (
    <CipGrubu label={label ?? t('label')} className={className}>
      {all ? (
        <CipBaglanti
          selected={value === undefined && !custom}
          href={{ pathname: path, query: withParam(query, param, undefined) }}
        >
          {t('all')}
        </CipBaglanti>
      ) : null}
      {presets.map((preset) => {
        const selected = value === preset;
        return (
          <CipBaglanti
            key={preset}
            selected={selected}
            href={{ pathname: path, query: withParam(query, param, selected ? undefined : preset) }}
          >
            {t(LABEL_KEYS[preset])}
          </CipBaglanti>
        );
      })}
    </CipGrubu>
  );
}
