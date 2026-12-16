'use client';

import { TicketsError } from '@/features/my-events/components/tickets-fallback';

/** Biletler listesinin hata sınırı (B17 `durum=hata`). */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <TicketsError page="list" reset={reset} />;
}
