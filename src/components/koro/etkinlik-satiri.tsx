import { CheckIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import type { EtkinlikKartiVerisi } from './etkinlik-karti';
import { TakvimYapragi } from './takvim-yapragi';

/**
 * Etkinlik satırı (koro-design `EtkinlikSatiri`): küçük takvim yaprağı, ad (bağlantı, satırı kaplar), "kulüp · yer ·
 * saat" ve sağda en çok bir durum. Biletler, kulüp paneli ve yoğun listeler için; veri `EtkinlikKartiVerisi` ile aynı.
 * Satırlar `EtkinlikListesi` (`<ul>`) içinde, aralarında 1,5 px kıl (ilk satırın üstünde de).
 */
export type EtkinlikSatiriDurumu = 'registered' | 'waitlist' | 'new' | 'full';

const STATUS_CLASSES: Record<EtkinlikSatiriDurumu, string> = {
  registered: 'bg-koro-limon text-koro-limon-ustu',
  waitlist: 'bg-secondary text-secondary-foreground',
  new: 'bg-koro-mor text-koro-mor-ustu',
  full: 'border-[1.5px] border-border text-muted-foreground',
};

export function EtkinlikListesi({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="etkinlik-listesi"
      className={cn('m-0 list-none border-b-[1.5px] p-0', className)}
      {...props}
    />
  );
}

export function EtkinlikSatiri({
  event,
  status,
  headingLevel = 3,
  end,
  className,
}: {
  event: EtkinlikKartiVerisi;
  status?: EtkinlikSatiriDurumu;
  headingLevel?: 2 | 3 | 4;
  /** Satır sonu öğesi (panelde `⋯` menüsü); bağlantının üst katmanında durur. */
  end?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('koro.event');
  const format = useFormatter();
  const Heading = (['h2', 'h3', 'h4'] as const)[headingLevel - 2]!;
  const start = new Date(event.startsAt);
  const { timeZone } = event;
  const time = event.allDay
    ? t('allDay')
    : format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone });
  const details = [event.organizer?.name, event.online ? t('online') : event.place, time].filter(
    Boolean,
  );

  return (
    <li
      data-slot="etkinlik-satiri"
      className={cn(
        'relative flex items-center gap-4 border-t-[1.5px] py-4 panel:gap-3 panel:py-2.5',
        'has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring',
        className,
      )}
    >
      <TakvimYapragi date={start} timeZone={timeZone} size="sm" />
      <div data-slot="etkinlik-satiri-metin" className="flex min-w-0 grow flex-col gap-1">
        <Heading className="my-0 truncate text-lg leading-6 font-bold panel:text-[15px] panel:leading-[22px] panel:font-semibold">
          <Link
            href={event.href}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </Heading>
        <p className="truncate text-sm text-muted-foreground tabular-nums panel:text-[13px]">
          {details.join(' · ')}
        </p>
      </div>
      {status ? (
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold',
            STATUS_CLASSES[status],
          )}
        >
          {status === 'registered' ? <CheckIcon aria-hidden="true" className="size-3.5" /> : null}
          {t(`status.${status}`)}
        </span>
      ) : null}
      {end ? <div className="relative z-10 shrink-0">{end}</div> : null}
    </li>
  );
}
