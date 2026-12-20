'use client';

import { TriangleAlertIcon, CircleAlertIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { esikAltiDokusu } from '@/components/koro/grafik/grafik';
import { ESIK_ALTI_ORANI } from '@/components/koro/grafik/oran';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { UcSes } from '@/components/ui/uc-ses';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import type { EstimateText as Estimate } from '../estimate';

/** Go'nun oran sınırı kodu (günlük sayım bütçesi bitti; 429). */
export const RATE_LIMITED = 'errors.rate_limited';

/**
 * Kitle düzenleyicisinin "Tahmini kitle" kartı (WEB-113; prototip `kitle.html` `p2-sayim`, sağda yapışkan): hâller
 * boş (ölçüt yok), sayılıyor (iskelet + "Sayılıyor…"), sayı ("yaklaşık N öğrenci"), eşik altı (taralı çubuk, sayı yok),
 * çok az (değer alt sınırı, rozet + uyarı), sayım hakkı bitti (429) ve diğer hata. Sayı yalnız Go'nun tahmini; tanım
 * değişmediyse yeniden sayılmaz (aynı seçim aynı sayıyı gösterir, bütçe harcanmaz).
 */
export function SayimKarti({
  empty,
  pending,
  result,
  saved,
  countedAt,
  changed,
  tooSmall,
  exhausted,
  errorText,
  blocked,
  wait,
  waitId,
  onCount,
  actions,
}: {
  empty: boolean;
  pending: boolean;
  result: Estimate | undefined;
  saved: boolean;
  countedAt?: string;
  changed: boolean;
  tooSmall: boolean;
  exhausted: boolean;
  errorText?: string;
  blocked: boolean;
  wait: ReactNode;
  waitId?: string;
  onCount: () => void;
  actions?: ReactNode;
}) {
  const t = useTranslations('outreach.count');
  const format = useFormatter();
  const unchanged = result !== undefined;
  const unchangedId = 'sayim-degismedi';
  const kapali = blocked || empty || unchanged || exhausted;
  const sayi = 'm-0 text-[28px] leading-[34px] font-bold tracking-[-0.02em] tabular-nums';
  let govde: ReactNode;
  if (empty) {
    govde = (
      <>
        <p className={cn(sayi, 'text-muted-foreground')} aria-live="polite">
          —
        </p>
        <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('aside.empty')}</p>
      </>
    );
  } else if (pending) {
    govde = (
      <>
        <p className={sayi} aria-busy="true">
          <span className="block h-7 w-(--oran) rounded-[10px] bg-muted koro-oran-60" />
        </p>
        <p role="status" className="m-0 panel-govde-kucuk text-muted-foreground">
          {t('counting')}
        </p>
      </>
    );
  } else if (tooSmall) {
    govde = (
      <>
        <p className={sayi} aria-live="polite">
          <DurumCipi ton="uyari" simge="uyari">
            {t('aside.tooSmall')}
          </DurumCipi>
        </p>
        <p role="alert" className="m-0 panel-govde-kucuk text-foreground">
          {t('aside.tooSmallBody')}
        </p>
      </>
    );
  } else if (result?.key === 'belowThreshold') {
    govde = (
      <>
        <p className={sayi} aria-live="polite">
          {t('aside.below')}
        </p>
        <span aria-hidden="true" className="block h-3 overflow-hidden rounded-md bg-(--veri-iz)">
          <span
            className={cn('block h-full w-(--oran) rounded-md', esikAltiDokusu, ESIK_ALTI_ORANI)}
          />
        </span>
        <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('aside.belowBody')}</p>
      </>
    );
  } else {
    govde = (
      <>
        <p className={sayi} aria-live="polite">
          {result && result.key === 'approx'
            ? t.rich('aside.approx', {
                count: result.count,
                q: (chunks) => (
                  <span className="font-semibold text-muted-foreground">{chunks}</span>
                ),
              })
            : '—'}
        </p>
        {errorText ? (
          <p role="alert" className="m-0 flex items-start gap-2 panel-govde-kucuk text-destructive">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {errorText}
          </p>
        ) : null}
      </>
    );
  }
  return (
    <aside
      aria-labelledby="sayim-etiket"
      className="flex flex-col gap-3 rounded-2xl bg-card px-6 py-5 ring-1 ring-border ring-inset lg:sticky lg:top-20"
    >
      <p id="sayim-etiket" className="m-0 panel-govde-kucuk font-semibold text-muted-foreground">
        {saved ? t('aside.saved') : t('aside.label')}
      </p>
      {govde}
      {countedAt ? (
        <time dateTime={countedAt} className="panel-govde-kucuk text-muted-foreground">
          {format.dateTime(new Date(countedAt), {
            dateStyle: 'medium',
            timeZone: 'Europe/Istanbul',
          })}
        </time>
      ) : null}
      {changed && !pending ? (
        <p role="status" className="m-0 panel-govde-kucuk">
          {t('aside.changed')}
        </p>
      ) : null}
      {exhausted ? (
        <div role="alert" className="flex items-start gap-3">
          <CircleAlertIcon aria-hidden="true" className="size-6 shrink-0 text-destructive" />
          <div className="flex flex-col gap-0.5">
            <p className="m-0 text-[15px] leading-[22px] font-bold">{t('aside.exhausted')}</p>
            <p className="m-0 panel-govde-kucuk text-muted-foreground">
              {t('aside.exhaustedBody')}
            </p>
          </div>
        </div>
      ) : null}
      <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('aside.budget')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (!kapali) onCount();
          }}
          aria-disabled={kapali || undefined}
          aria-busy={pending || undefined}
          aria-describedby={
            [waitId, unchanged ? unchangedId : undefined].filter(Boolean).join(' ') || undefined
          }
          className={buttonVariants({
            variant: 'secondary',
            className: 'h-auto whitespace-normal',
          })}
        >
          {pending ? (
            <>
              <UcSes animated size="xs" />
              {t('counting')}
            </>
          ) : result || changed ? (
            t('aside.recount')
          ) : (
            t('aside.count')
          )}
        </button>
        {actions}
      </div>
      {wait}
      {unchanged ? (
        <p id={unchangedId} className="m-0 panel-govde-kucuk text-muted-foreground">
          {t('aside.unchanged')}
        </p>
      ) : null}
      <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('aside.privacy')}</p>
    </aside>
  );
}
