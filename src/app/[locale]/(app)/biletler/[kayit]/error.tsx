'use client';

import { TicketsError } from '@/features/my-events/components/tickets-fallback';

/** Bilet sayfasının hata sınırı (B18 `durum=hata`). */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <TicketsError page="ticket" reset={reset} />;
}
