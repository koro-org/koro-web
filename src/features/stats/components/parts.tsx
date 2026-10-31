import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { FROM_PARAM, TO_PARAM } from '@/features/audit/filters';
import { Link } from '@/i18n/navigation';
import type { AudienceCountDTO, RangeDTO } from '@/lib/api/generated/model';

import { estimateView } from '../format';

/**
 * Panel istatistiklerinin ortak parçaları (WEB-049; sunucu bileşenleri). Kutucuklar `StatGrid`/`Stat` (WEB-048b),
 * kırılımlar `DescriptionList`. Sayılar Go'nun; burada yalnız biçim (`format.number`, yüzde) ve metin seçimi var.
 */
export async function statsText() {
  const [t, format] = await Promise.all([getTranslations('stats'), getFormatter()]);
  const num = (n: number) => format.number(n);
  return {
    t,
    format,
    num,
    /** Go'nun 0–1 oranı → yüzde; `null` → "—". */
    rate: (r: number | null) =>
      r === null ? t('none') : format.number(r, { style: 'percent', maximumFractionDigits: 1 }),
    /** k ≥ 10 kişi tahmini → "< 10" / "N+". */
    estimate: (e: AudienceCountDTO) => {
      const v = estimateView(e);
      return v.kind === 'below' ? t('estimate.below') : t('estimate.atLeast', { count: v.count });
    },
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

/** Anahtar → sayı kırılımı (durum, rol, derece …); boşsa hiç çizilmez. */
export function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: readonly { key: string; label: string; value: string }[];
}) {
  if (rows.length === 0) return null;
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

/**
 * Tarih aralığı seçici: aynı sayfaya GET (`baslangic`, `bitis`; kişisel değil). Alanlar Go'nun yanıtladığı aralıkla
 * dolar; "varsayılan" bağlantısı süzgeçsiz sayfadır (Go'nun varsayılanı). Geçersiz aralık uyarısı sayfayı düşürmez.
 */
export async function StatsRangeForm({
  id,
  path,
  range,
  today,
  invalid,
}: {
  id: string;
  path: string;
  range: RangeDTO;
  today: string;
  invalid: boolean;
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
        <p className="flex flex-wrap items-center gap-3">
          <button type="submit" className={buttonVariants()}>
            {t('range.apply')}
          </button>
          <Link href={path} className="text-sm">
            {t('range.reset')}
          </Link>
        </p>
      </form>
      <p className="text-sm text-muted-foreground">{t('range.hint')}</p>
    </section>
  );
}
