import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { FieldError, FieldHint, fieldClasses } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { FROM_PARAM, TO_PARAM } from '@/features/audit/filters';
import { Link } from '@/i18n/navigation';
import type { AudienceCountDTO, RangeDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import {
  type FilterRejection,
  rangeSearch,
  STATS_FILTER_PARAMS,
  type StatsFilterKey,
} from '../filters';
import { estimateView } from '../format';
import type { StatsQuery } from '../range';

/**
 * Panel istatistiklerinin ortak parçaları (WEB-049; sunucu bileşenleri). Kutucuklar `StatGrid`/`Stat` (WEB-048b),
 * kırılımlar `DescriptionList`. Sayılar Go'nun; burada yalnız biçim (`format.number`, yüzde) ve metin seçimi var.
 */
export async function statsText() {
  const [t, format] = await Promise.all([getTranslations('stats'), getFormatter()]);
  const num = (n: number) => format.number(n);
  /** Kişi tahmini: sayı varsa `shown` ile, yoksa eşik altı metni (süzgeçli kartta `narrowed`). */
  const people =
    (
      shown: 'atLeast' | 'approx',
      below: 'estimate.below' | 'estimate.belowPeriod',
      narrowed: 'filters.notEnough' | 'filters.notEnoughPeriod',
    ) =>
    (e: AudienceCountDTO, filtered = false) => {
      const v = estimateView(e);
      if (v.kind === 'atLeast') return t(`estimate.${shown}`, { count: v.count });
      return t(filtered ? narrowed : below);
    };
  return {
    t,
    format,
    num,
    /** Go'nun 0–1 oranı → yüzde; `null` → "—". */
    rate: (r: number | null) =>
      r === null ? t('none') : format.number(r, { style: 'percent', maximumFractionDigits: 1 }),
    /**
     * k ≥ 10 kişi tahmini → "< 10" / "N+". Süzgeçli kartta (WEB-085) eşik altı "yeterli veri yok (10'dan az)": daralmış
     * grubun sayısı uydurulmaz.
     */
    estimate: people('atLeast', 'estimate.below', 'filters.notEnough'),
    /**
     * Üniversitenin dönem sayısı (yeni profil, kulüp katılımcısı) → "20’den az" / "N+". Go burada alt sınır verir:
     * 10–19 kişide de sayı gelmeyebilir (BE-326), bu yüzden "10’dan az" yazılmaz.
     */
    periodEstimate: people('atLeast', 'estimate.belowPeriod', 'filters.notEnoughPeriod'),
    /**
     * Segmentin saklı kitle tahmini → "< 10" / "≈ N": sayı yuvarlanmış ve tanıma bağlı sabit bir sapmalıdır (BE-203),
     * "en az" denmez. Eşik altı `estimate` ile aynı.
     */
    audience: people('approx', 'estimate.below', 'filters.notEnough'),
    day: (day: string) =>
      format.dateTime(new Date(`${day}T12:00:00Z`), {
        dateStyle: 'medium',
        timeZone: 'Europe/Istanbul',
      }),
  };
}

export function StatsSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <SectionCard aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </SectionCard>
  );
}

/**
 * Anahtar → sayı kırılımı (durum, rol, derece …); boşsa hiç çizilmez. `empty` verilirse (süzgeçli kart, WEB-085) boş
 * kırılım yerine o metin yazılır: 10'dan küçük gruplar Go'dan gelmez, "yok" değil "yeterli veri yok"tur.
 */
export function Breakdown({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: readonly { key: string; label: string; value: string }[];
  empty?: string;
}) {
  if (rows.length === 0) {
    return empty ? (
      <>
        <h3>{title}</h3>
        <p className="text-muted-foreground">{empty}</p>
      </>
    ) : null;
  }
  return (
    <>
      <h3>{title}</h3>
      <DescriptionList>
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd className="tabular-nums">{row.value}</dd>
          </div>
        ))}
      </DescriptionList>
    </>
  );
}

/** Panel süzgecinin alanı (WEB-085): seçenekler public dizinden ya da yanıttan; `value` uygulanan değer. */
export type StatsFilterField = {
  key: StatsFilterKey;
  label: string;
  options: readonly { value: string; label: string }[];
  value?: string;
  hint?: string;
  /** Seçenek yok (ör. şirkette üniversite seçilmeden bölüm): seçici yerine bu açıklama. */
  unavailable?: string;
  rejected?: FilterRejection;
};

export type StatsFilterSet = {
  fields: readonly StatsFilterField[];
  /** Süzgeçlerin hangi kartları daralttığı. */
  note: string;
  /** Adresteki aralık: "süzgeçleri kaldır" bağlantısı onu korur. */
  rangeQuery: StatsQuery;
  active: boolean;
};

function withSearch(path: string, search: Record<string, string>): string {
  const query = new URLSearchParams(search).toString();
  return query ? `${path}?${query}` : path;
}

async function StatsFilterSelect({ id, field }: { id: string; field: StatsFilterField }) {
  const { t } = await statsText();
  const controlId = `${id}-${field.key}`;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const error = field.rejected ? t(`filters.rejected.${field.rejected}`) : undefined;
  const describedBy = [field.hint || field.unavailable ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cn(fieldClasses.root, 'mb-0')}>
      {field.unavailable ? (
        <p id={controlId} className={fieldClasses.label}>
          {field.label}
        </p>
      ) : (
        <label htmlFor={controlId} className={fieldClasses.label}>
          {field.label}
        </label>
      )}
      {field.hint || field.unavailable ? (
        <FieldHint id={hintId}>{field.unavailable ?? field.hint}</FieldHint>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      {field.unavailable ? null : (
        <select
          id={controlId}
          name={STATS_FILTER_PARAMS[field.key]}
          defaultValue={field.value ?? ''}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={fieldClasses.control}
        >
          <option value="">{t('filters.all')}</option>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

/**
 * Tarih aralığı seçici: aynı sayfaya GET (`baslangic`, `bitis`; kişisel değil). Alanlar Go'nun yanıtladığı aralıkla
 * dolar; "varsayılan" bağlantısı süzgeçsiz sayfadır (Go'nun varsayılanı). Geçersiz aralık uyarısı sayfayı düşürmez.
 * Panel süzgeçleri (WEB-085, `filters`) aynı formda: tek gönderim aralığı ve süzgeçleri birlikte adrese yazar,
 * "süzgeçleri kaldır" aralığı korur; reddedilen süzgecin nedeni kendi alanında. `wholeMonths`: Go aralığı bütün takvim
 * aylarıyla yanıtlar (üniversite, BE-326); formun altındaki açıklama bunu söyler.
 */
export async function StatsRangeForm({
  id,
  path,
  range,
  today,
  invalid,
  filters,
  wholeMonths = false,
}: {
  id: string;
  path: string;
  range: RangeDTO;
  today: string;
  invalid: boolean;
  filters?: StatsFilterSet;
  wholeMonths?: boolean;
}) {
  const { t, day } = await statsText();
  // Tarayıcı doğrulaması gönderimi engellemesin: Go'nun aralığı (gün dönümünde) sunucunun bugününü aşabilir.
  const max = range.to > today ? range.to : today;
  return (
    <section aria-labelledby={`${id}-title`} className="mb-4">
      <h2 id={`${id}-title`} className="sr-only">
        {t('range.label')}
      </h2>
      <p className="text-muted-foreground">
        {t('range.period', { from: day(range.from), to: day(range.to) })}
      </p>
      {invalid ? (
        <Notice role="status" variant="warning" className="mb-2">
          {t('range.invalid')}
        </Notice>
      ) : null}
      <form method="get" aria-label={t('range.label')} className="flex flex-wrap items-end gap-3">
        <p className="flex flex-col">
          <label htmlFor={`${id}-from`}>{t('range.from')}</label>
          <input
            id={`${id}-from`}
            type="date"
            name={FROM_PARAM}
            defaultValue={range.from}
            max={max}
          />
        </p>
        <p className="flex flex-col">
          <label htmlFor={`${id}-to`}>{t('range.to')}</label>
          <input id={`${id}-to`} type="date" name={TO_PARAM} defaultValue={range.to} max={max} />
        </p>
        {filters ? (
          <fieldset className={cn(fieldClasses.fieldset, 'mb-0 w-full')}>
            <legend className={fieldClasses.legend}>{t('filters.legend')}</legend>
            <FieldHint className="mb-2">{filters.note}</FieldHint>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filters.fields.map((field) => (
                <StatsFilterSelect key={field.key} id={id} field={field} />
              ))}
            </div>
          </fieldset>
        ) : null}
        <p className="flex flex-wrap items-center gap-3">
          <button type="submit" className={buttonVariants()}>
            {t('range.apply')}
          </button>
          <Link href={path} className="text-sm">
            {t('range.reset')}
          </Link>
          {filters?.active ? (
            <Link href={withSearch(path, rangeSearch(filters.rangeQuery))} className="text-sm">
              {t('filters.clear')}
            </Link>
          ) : null}
        </p>
      </form>
      <p className="text-sm text-muted-foreground">
        {t(wholeMonths ? 'range.hintMonths' : 'range.hint')}
      </p>
    </section>
  );
}
