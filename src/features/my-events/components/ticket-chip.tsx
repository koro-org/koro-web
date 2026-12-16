import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Bilet durumu rozeti (koro-design `koro-durum`; B17 satır sonu, B18 yan sütun). Tonlar: `kayitli` (limon: onaylandı,
 * katıldın), `bekleme` (açık mavi: onay ya da sıra bekleniyor; kapanmış kayıt da nötr), `iptal` (hata çizgisi:
 * etkinlik iptal). Anlam renkte kalmaz: metin durumu söyler.
 */
export type TicketChipTone = 'kayitli' | 'bekleme' | 'iptal';

const TONES: Record<TicketChipTone, string> = {
  kayitli: 'bg-koro-limon text-koro-limon-ustu',
  bekleme: 'bg-secondary text-secondary-foreground',
  iptal: 'border-[1.5px] border-destructive bg-card text-destructive',
};

export function TicketChip({
  tone,
  children,
  className,
}: {
  tone: TicketChipTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-3.5 py-1.5 text-sm leading-[18px] font-semibold whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
