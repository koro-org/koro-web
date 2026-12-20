import { useTranslations } from 'next-intl';

import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { panelSecimClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { PERIOD_PARAM, type StatsPeriod } from '@/features/stats/range';
import { cn } from '@/lib/utils';

/** Seçicideki sıra (prototip `s1-donem-sec`: Son 30 gün, Son 7 gün, Son 90 gün). */
const DONEMLER = ['30', '7', '90'] as const satisfies readonly StatsPeriod[];

/**
 * Sonuçlar sayfasının tek aracı (WEB-169; koro-design v1.2 `sonuclar.mjs` `donemSecici`): başlık satırının sağında
 * dönem seçici (Son 7/30/90 gün). Demografik filtre v1.2'de arayüzden kalktı. Bilinçli GET süzgeci (sunucu bileşeni):
 * JS açıkken seçim hemen uygulanır (`FilterAutoSubmit`), JS'siz "Uygula" düğmesi gönderir. Parametre kişisel değil.
 */
export function SonucDonemi({ period }: { period: StatsPeriod | 'ozel' }) {
  const t = useTranslations('company.insights');
  return (
    <form
      method="get"
      aria-label={t('sonuclar.donem')}
      className="m-0 flex flex-wrap items-center gap-2"
    >
      <FilterAutoSubmit />
      <label htmlFor="sonuclar-donem" className="sr-only">
        {t('sonuclar.donem')}
      </label>
      <select
        id="sonuclar-donem"
        name={PERIOD_PARAM}
        defaultValue={period === 'ozel' ? '' : period}
        data-auto-submit=""
        className={cn(panelSecimClassName, 'min-w-36')}
      >
        {period === 'ozel' ? <option value="">{t('donemAdi.ozel')}</option> : null}
        {DONEMLER.map((p) => (
          <option key={p} value={p}>
            {t(`donemAdi.${p}`)}
          </option>
        ))}
      </select>
      <button type="submit" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
        {t('sonuclar.uygula')}
      </button>
    </form>
  );
}
