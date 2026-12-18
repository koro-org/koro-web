import { CheckIcon, XIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * Çip (koro-design `Cip`): listeyi süzen kısa seçenek. Seçim değişince liste hemen değişir, "Uygula" yok. Liste
 * sayfalarında çip **bağlantıdır** (adres = filtre durumu, JS'siz çalışır): seçili çip `aria-current="true"` + onay
 * simgesi (renk tek başına durumu taşımaz; ayrı sayfaysa `page`), iki temada da `mor` dolgu + beyaz yazı (koro-design#3 A1: gece temada
 * dolgu düğme lavantadır, seçili çip mor kalır). Dokunma hedefi 44 px;
 * panelde 36 px, 1024 px altında yine 44 (koro-design panel.css `p2-cipler`).
 */
export const chipClassName =
  'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border-[1.5px] border-input bg-card px-4 text-[15px] font-semibold whitespace-nowrap text-foreground no-underline transition-colors hover:bg-accent focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current]:border-koro-mor aria-[current]:bg-koro-mor aria-[current]:text-koro-mor-ustu panel:min-h-9 panel:max-lg:min-h-11 panel:text-sm';

/** Bağlantı hedefi: yol ve (filtre) sorgusu; `Link` dili ekler. */
export type ChipHref = string | { pathname: string; query?: Record<string, string> };

export function CipBaglanti({
  href,
  selected = false,
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href'> & {
  href: ChipHref;
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={selected ? 'true' : undefined}
      className={cn(chipClassName, className)}
      {...props}
    >
      {selected ? <CheckIcon aria-hidden="true" className="size-4 shrink-0" /> : null}
      {children}
    </Link>
  );
}

/** Etkin filtre çipi: "YTÜ ×"; bağlantı o filtreyi kaldırır. `label` erişilebilir adıdır ("YTÜ filtresini kaldır"). */
export function KaldirilabilirCip({
  href,
  label,
  children,
  className,
}: {
  href: ChipHref;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(chipClassName, 'min-h-9 bg-secondary px-3 text-sm', className)}
    >
      <span className="truncate">{children}</span>
      <XIcon aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  );
}

/** Çip grubu (DS: `role="group"` + `aria-label`). */
export function CipGrubu({
  label,
  className,
  ...props
}: ComponentProps<'div'> & { label: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex flex-wrap gap-2.5 panel:gap-2', className)}
      {...props}
    />
  );
}
