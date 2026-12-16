import { useFormatter } from 'next-intl';

import { cn } from '@/lib/utils';

import { dayKey } from './dates';

/**
 * Takvim yaprağı (koro-design `TakvimYapragi`): gün `mor` sol sayfada, ayın kısa adı `mandalina` sağ sayfada, sırtın
 * üstünde `limon` nokta. Saat ve yer yaprağa girmez, yanındaki metinde durur; bir kartta tek yaprak.
 * - `size="md"` 104×78 (kart), `size="sm"` 76×58 (liste satırı, panel, kart zamanı), `size="xs"` 48×37 (panel tablo
 *   satırı, paket kartı), `size="hafta"` gün listesinin yaprağı (S1 `koro-hafta__yaprak`): dar ekranda 76×58, 1024 px
 *   üstünde 132×100.
 * - `framed`: kapağın üstüne taşan yaprak kartın zemin rengiyle 4 px çerçeve alır.
 * - `decorative`: tarih yanındaki başlıkta okunuyorsa yaprak bütünüyle ekran okuyucudan gizlenir (gün listesi).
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
  hafta: {
    root: 'h-[58px] w-[76px] gap-[3px] after:-top-1.5 after:left-[calc(50%-6px)] after:size-3 lg:h-[100px] lg:w-[132px] lg:gap-[5px] lg:after:-top-2.5 lg:after:left-[calc(50%-10px)] lg:after:size-5',
    day: 'rounded-[12px_4px_4px_12px] text-[23px] lg:rounded-[20px_6px_6px_20px] lg:text-[44px]',
    month: 'rounded-[4px_12px_12px_4px] text-[13px] lg:rounded-[6px_20px_20px_6px] lg:text-xl',
  },
  /** Panel tablo satırı ve paket kartı (koro-design panel `p1-takvim`, 48×37; WEB-114). */
  xs: {
    root: 'h-[37px] w-12 gap-0.5 after:-top-1 after:left-[calc(50%-4px)] after:size-2',
    day: 'rounded-[8px_3px_3px_8px] text-base',
    month: 'rounded-[3px_8px_8px_3px] text-[11px]',
  },
} as const;

export function TakvimYapragi({
  date,
  timeZone,
  size = 'md',
  framed = false,
  decorative = false,
  className,
}: {
  /** An (ISO dizgi ya da `Date`). */
  date: string | Date;
  timeZone: string;
  size?: keyof typeof SIZES;
  framed?: boolean;
  decorative?: boolean;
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
      aria-hidden={decorative || undefined}
      className={cn(
        'relative inline-flex shrink-0 font-bold',
        "after:absolute after:rounded-full after:bg-koro-limon after:content-['']",
        framed && 'after:shadow-[0_0_0_3px_var(--card)]',
        s.root,
        className,
      )}
    >
      {decorative ? null : <span className="sr-only">{full}</span>}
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
