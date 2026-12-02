'use client';

import { useFormatter } from 'next-intl';
import type { ComponentProps } from 'react';

import { IMPORTED_EVENT_TIME_ZONE } from '@/features/imported-events/view';
import { Link } from '@/i18n/navigation';
import type { AdminImportedEventDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

/**
 * Kuyruk satırı: "Başlık / Kulüp · kaynak · 27 Kas". Bağlantıdır (`?secili=<uuid>`, JS'siz de açılır); JS açıkken
 * gezinmeden seçer. Seçili satır `aria-current`.
 */
export function ReviewRow({
  event,
  selected,
  href,
  onSelect,
}: {
  event: AdminImportedEventDTO;
  selected: boolean;
  href: ComponentProps<typeof Link>['href'];
  onSelect: () => void;
}) {
  const format = useFormatter();
  const date = format.dateTime(new Date(event.starts_at), {
    day: 'numeric',
    month: 'short',
    timeZone: IMPORTED_EVENT_TIME_ZONE,
  });
  return (
    <Link
      id={`review-row-${event.id}`}
      href={href}
      scroll={false}
      aria-current={selected ? 'true' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onSelect();
      }}
      className={cn(
        'flex min-w-0 flex-col rounded-lg border border-transparent px-3 py-2 text-foreground no-underline hover:bg-accent',
        'aria-[current=true]:border-primary aria-[current=true]:bg-accent',
      )}
    >
      <span className="truncate font-semibold">{event.title}</span>
      <span className="truncate text-sm text-muted-foreground">
        {[event.club?.name, event.source_host, date].filter(Boolean).join(' · ')}
      </span>
    </Link>
  );
}
