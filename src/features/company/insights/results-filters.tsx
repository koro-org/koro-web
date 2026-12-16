import { useTranslations } from 'next-intl';

import { Ikincil } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import type { StatsFilterSet } from '@/features/stats/components/parts';
import { PERIOD_PARAM, STATS_PERIODS, type StatsPeriod } from '@/features/stats/range';
import { STATS_FILTER_PARAMS } from '@/features/stats/filters';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * Sonuçlar sayfasının araçları (WEB-113; prototip P2 `p2-araclar-satiri`): "Dönem" (bütün kartlar; Son 7/30/90 gün)
 * ve "Filtre" grubu (üniversite, bölüm, sınıf, kulüp kategorisi; yalnız Kitleler ve Bildirim gönderimleri kartları).
 * Bilinçli GET süzgeci (sunucu bileşeni, JS'siz çalışır; parametreler kişisel değil: dizin kimliği, sınıf, kategori).
 * Seçenekler ve reddedilen değerin nedeni `companyFilterSet`'ten (WEB-085); seçili görünen = uygulanan.
 */
const kucukSecim = cn(
  fieldClasses.control,
  'w-auto max-w-full min-w-36 rounded-full panel:min-h-11 lg:panel:min-h-9',
);

export function SonucFiltreleri({
  temizle,
  period,
  filters,
}: {
  /** "Filtreleri temizle": dönemi koruyan, filtresiz adres. */
  temizle: string;
  period: StatsPeriod | 'ozel';
  filters: StatsFilterSet;
}) {
  const t = useTranslations('company.insights');
  const tStats = useTranslations('stats.filters');
  const hatalar = filters.fields.filter((f) => f.rejected);
  return (
    <form
      method="get"
      aria-label={t('sonuclar.filtre')}
      className="m-0 flex flex-wrap items-center gap-x-6 gap-y-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label
          htmlFor="sonuclar-donem"
          className="panel-govde-kucuk font-semibold text-muted-foreground"
        >
          {t('sonuclar.donem')}
        </label>
        <select
          id="sonuclar-donem"
          name={PERIOD_PARAM}
          defaultValue={period === 'ozel' ? '' : period}
          className={kucukSecim}
        >
          {period === 'ozel' ? <option value="">{t('donemAdi.ozel')}</option> : null}
          {(['30', '7', '90'] as const satisfies readonly (typeof STATS_PERIODS)[number][]).map(
            (p) => (
              <option key={p} value={p}>
                {t(`donemAdi.${p}`)}
              </option>
            ),
          )}
        </select>
      </div>
      <div
        role="group"
        aria-labelledby="sonuclar-filtre-ad"
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <span
          id="sonuclar-filtre-ad"
          className="panel-govde-kucuk font-semibold text-muted-foreground"
        >
          {t('sonuclar.filtre')}
        </span>
        {filters.fields.map((field) => {
          const id = `sonuclar-${field.key}`;
          return (
            <span key={field.key} className="contents">
              <label htmlFor={id} className="sr-only">
                {field.label}
              </label>
              <select
                id={id}
                name={STATS_FILTER_PARAMS[field.key]}
                defaultValue={field.unavailable ? '' : (field.value ?? '')}
                disabled={Boolean(field.unavailable)}
                aria-invalid={field.rejected ? true : undefined}
                aria-describedby={field.rejected ? `${id}-hata` : undefined}
                className={kucukSecim}
              >
                <option value="">{t(`sonuclar.tum.${field.key as 'university_id'}`)}</option>
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </span>
          );
        })}
        <button type="submit" className={buttonVariants()}>
          {t('sonuclar.uygula')}
        </button>
        {filters.active ? (
          <Link href={temizle} className={buttonVariants({ variant: 'secondary' })}>
            {t('sonuclar.temizle')}
          </Link>
        ) : null}
      </div>
      {hatalar.map((field) => (
        <p
          key={field.key}
          id={`sonuclar-${field.key}-hata`}
          className={cn(fieldClasses.error, 'm-0 basis-full')}
        >
          {field.label}: {tStats(`rejected.${field.rejected!}`)}
        </p>
      ))}
      <Ikincil className="basis-full">{t('sonuclar.not')}</Ikincil>
    </form>
  );
}
