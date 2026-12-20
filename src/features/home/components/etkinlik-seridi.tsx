import { TicketIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { KaynakRozeti } from '@/components/koro/kaynak';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { Link } from '@/i18n/navigation';

/**
 * "Önümüzdeki hafta" satırı (koro-design S1 `koro-satir`): küçük takvim yaprağı, ad (bağlantı, satırı kaplar),
 * "Pazartesi · 18:30 · Kulüp · Üniversite" ve sağda Koro etkinliğinde "Koro'da kayıt" (öneri; kayıt Koro'da olan
 * etkinliği toplanandan ayırır), toplananda kaynak. Bant içinde beyaz kart; 640 px altında sağdaki işaret alt satıra iner.
 */
export function EtkinlikSeridi({ event }: { event: EtkinlikKartiVerisi }) {
  const t = useTranslations('koro.event');
  const tHome = useTranslations('home.nextWeek');
  const format = useFormatter();
  const start = new Date(event.startsAt);
  const { timeZone } = event;
  const when = [
    format.dateTime(start, { weekday: 'long', timeZone }),
    event.allDay
      ? t('allDay')
      : format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone }),
  ].join(' · ');
  const detail = [
    event.organizer?.name,
    event.organizer?.university,
    event.online ? t('online') : event.place,
  ].filter(Boolean);
  const source = event.kind === 'imported' ? event.source : undefined;
  return (
    <article className="relative grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 rounded-koro-kart bg-card p-4 text-card-foreground has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:pr-5">
      <TakvimYapragi
        date={start}
        timeZone={timeZone}
        size="sm"
        className="row-span-2 mt-1.5 self-start sm:row-span-1 sm:mt-0 sm:self-center"
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="m-0 line-clamp-2 text-[17px] leading-[22px] font-bold tracking-[-0.01em]">
          <Link
            href={event.href}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </h3>
        <p className="m-0 text-sm leading-5 break-words text-muted-foreground">
          <time dateTime={event.startsAt}>{when}</time>
          {detail.length > 0 ? ` · ${detail.join(' · ')}` : null}
        </p>
      </div>
      {source ? (
        <KaynakRozeti
          source={source}
          className="col-start-2 justify-self-start text-[13px] leading-[18px] font-medium sm:col-start-3 sm:justify-self-end"
        />
      ) : (
        <span className="col-start-2 inline-flex items-center gap-1.5 justify-self-start text-[13px] leading-[18px] font-semibold text-primary sm:col-start-3 sm:justify-self-end">
          <TicketIcon aria-hidden="true" className="size-4" />
          {tHome('koro')}
        </span>
      )}
    </article>
  );
}
