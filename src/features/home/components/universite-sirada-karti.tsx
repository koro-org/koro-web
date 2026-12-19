import { MapPinIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { AGENDA_TIME_ZONE } from '@/features/events/agenda';
import { universityPath } from '@/features/public/paths';
import type { UniversityCardView } from '@/features/universities/view';
import { Link } from '@/i18n/navigation';

/**
 * Ana sayfanın üniversite kartı (koro-design S1 `koro-universite--sade`): büyük kısa ad (bağlantı, kartı kaplar), tam ad,
 * şehir ve "Sıradaki" (öneri: üniversitenin en yakın etkinliği; yoksa satır yok). Sayı yok. Bant içinde beyaz kart;
 * 640 px altında kısa ad solda, bilgiler sağda.
 */
export function UniversiteSiradaKarti({
  university,
  next,
  now,
}: {
  university: UniversityCardView;
  next?: EtkinlikKartiVerisi;
  now: number;
}) {
  const t = useTranslations('home.universities');
  const event = useTranslations('koro.event');
  const format = useFormatter();
  const short = university.shortName ?? university.name;
  return (
    <article className="relative flex w-full min-w-0 flex-col rounded-koro-kart bg-card text-card-foreground has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring">
      <div className="flex flex-1 flex-col gap-2 p-5 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-x-4 max-sm:gap-y-0.5">
        <h3 className="m-0 text-[32px] leading-9 font-bold tracking-[-0.03em] max-sm:row-span-2 max-sm:min-w-19 max-sm:self-center max-sm:text-[28px] max-sm:leading-8">
          <Link
            href={universityPath(university.universityId)}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {short}
          </Link>
        </h3>
        {university.shortName ? (
          <p className="m-0 text-sm leading-5 text-muted-foreground">{university.name}</p>
        ) : null}
        <p className="m-0 inline-flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
          <MapPinIcon aria-hidden="true" className="size-4 shrink-0" />
          {university.city}
        </p>
        {next ? (
          <p className="m-0 mt-auto flex flex-col gap-0.5 border-t pt-3 text-sm leading-5 max-sm:col-span-2 max-sm:mt-2">
            <span className="text-[13px] leading-[18px] font-semibold text-muted-foreground">
              {Date.parse(next.startsAt) <= now ? (
                event('ongoing')
              ) : (
                <>
                  {t('next')} ·{' '}
                  <time dateTime={next.startsAt}>
                    {format.dateTime(new Date(next.startsAt), {
                      day: 'numeric',
                      month: 'long',
                      timeZone: AGENDA_TIME_ZONE,
                    })}
                  </time>
                </>
              )}
            </span>{' '}
            <span className="line-clamp-2 font-semibold sm:min-h-10">{next.title}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}
