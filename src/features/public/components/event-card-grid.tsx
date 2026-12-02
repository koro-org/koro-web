import { EtkinlikKarti, type EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { cn } from '@/lib/utils';

/**
 * Etkinlik kartı ızgarası (07 §4.1): ≥1024 px 4 sütun, 640–1023 px 2 sütun, <640 px tek sütun yatay kart. Kulüp ve
 * üniversite sayfası ortak kullanır; Koro ve toplanan etkinlik aynı kartla (07 Ç-4).
 */
export function EventCardGrid({
  events,
  headingLevel = 3,
  columns = 4,
  now,
  className,
}: {
  events: readonly EtkinlikKartiVerisi[];
  headingLevel?: 2 | 3 | 4;
  /** Geniş ekrandaki sütun sayısı (dar ana sütunda 3). */
  columns?: 3 | 4;
  /** Zamana bağlı rozetler ("Bugün", "Yeni") için istek anı. */
  now?: number;
  className?: string;
}) {
  return (
    <ul
      className={cn(
        'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2',
        columns === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
        className,
      )}
    >
      {events.map((event) => (
        <li key={`${event.kind}:${event.id}`} className="flex min-w-0">
          <EtkinlikKarti
            event={event}
            headingLevel={headingLevel}
            className="w-full"
            {...(now !== undefined ? { now } : {})}
          />
        </li>
      ))}
    </ul>
  );
}
