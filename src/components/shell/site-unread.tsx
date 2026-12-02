import { BellIcon } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/** Okunmamış bildirim sayısının gösterimi: 9'dan fazlası "9+" (07 §3.1 `[🔔 sayı]`). */
export function unreadText(count: number): string {
  return count > 9 ? '9+' : String(count);
}

/**
 * Simgenin köşesindeki sayı rozeti (üst çubuk zili, alt çubuk Bildirimler). Süs: sayı ekran okuyucuya bağlantının
 * adında ya da yanındaki gizli metinde söylenir. Renk `koro-mandalina` zemin + `-ustu` yazı (AA).
 */
export function UnreadDot({ count, className }: { count: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-koro-mandalina px-1 text-[11px] leading-none font-bold text-koro-mandalina-ustu tabular-nums',
        className,
      )}
    >
      {unreadText(count)}
    </span>
  );
}

/**
 * Üst çubuk zili (07 §3.1 `[🔔 sayı]`): bildirimler sayfasına bağlantı, köşede okunmamış sayısı. Bağlantının adı sayıyı
 * da söyler (`label`: "Bildirimler, 3 okunmamış").
 */
export function SiteBell({
  href,
  count,
  label,
  className,
}: {
  href: string;
  count: number;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative', className)}
    >
      <BellIcon aria-hidden="true" className="size-5!" />
      {count > 0 ? <UnreadDot count={count} className="absolute top-1.5 right-1" /> : null}
    </Link>
  );
}
