import { useFormatter } from 'next-intl';

import { cn } from '@/lib/utils';

import { dayKey } from './dates';

/**
 * Takvim yaprağı (koro-design `TakvimYapragi`): gün `mor` sol sayfada, ayın kısa adı `mandalina` sağ sayfada, sırtın
 * üstünde `limon` nokta. Saat ve yer yaprağa girmez, yanındaki metinde durur; bir kartta tek yaprak.
 * - `size="md"` 104×78 (kart), `size="sm"` 76×58 (liste satırı, panel).
 * - `framed`: kapağın üstüne taşan yaprak kartın zemin rengiyle 4 px çerçeve alır.
 * Tarih etkinliğin saat diliminde okunur. Ekran okuyucu tam tarihi `sr-only` metinden okur ("14 Kasım"), rakamlar
 * `aria-hidden`. Sunucu ve istemcide çalışır (async değil).
 */
const SIZES = {
  md: {
    root: 'h-[78px] w-[104px] gap-1 after:-top-2 after:left-[calc(50%-8px)] after:size-4',
    day: 'rounded-[16px_5px_5px_16px] text-[32px]',
    month: 'rounded-[5px_16px_16px_5px] text-base',
  },
  sm: {
    root: 'h-[58px] w-[76px] gap-[3px] after:-top-1.5 after:left-[calc(50%-6px)] after:size-3',
    day: 'rounded-[12px_4px_4px_12px] text-[23px]',
    month: 'rounded-[4px_12px_12px_4px] text-[13px]',
  },
} as const;

export function TakvimYapragi({
  date,
  timeZone,
  size = 'md',
  framed = false,
  className,
}: {
  /** An (ISO dizgi ya da `Date`). */
  date: string | Date;
  timeZone: string;
  size?: keyof typeof SIZES;
  framed?: boolean;
  className?: string;
}) {
  const format = useFormatter();
  const value = new Date(date);
  const day = format.dateTime(value, { day: 'numeric', timeZone });
  const month = format.dateTime(value, { month: 'short', timeZone });
  const full = format.dateTime(value, { day: 'numeric', month: 'long', timeZone });
  const s = SIZES[size];
  const frame = framed ? 'shadow-[0_0_0_4px_var(--card)]' : '';
  return (
    <time
      dateTime={dayKey(value, timeZone)}
      data-slot="takvim-yapragi"
      className={cn(
        'relative inline-flex shrink-0 font-bold',
        "after:absolute after:rounded-full after:bg-koro-limon after:content-['']",
        framed && 'after:shadow-[0_0_0_3px_var(--card)]',
        s.root,
        className,
      )}
    >
      <span className="sr-only">{full}</span>
      <span
        aria-hidden="true"
        className={cn(
          'flex flex-1 items-center justify-center bg-koro-mor tracking-[-0.03em] text-koro-mor-ustu tabular-nums',
          s.day,
          frame,
        )}
      >
        {day}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex flex-1 items-center justify-center bg-koro-mandalina text-koro-mandalina-ustu',
          s.month,
          frame,
        )}
      >
        {month}
      </span>
    </time>
  );
}
