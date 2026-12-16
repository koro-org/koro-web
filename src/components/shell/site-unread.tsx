import { BellIcon } from 'lucide-react';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { siteIconButtonClass } from './site-styles';

/** Okunmamış bildirim sayısının gösterimi: 9'dan fazlası "9+" (07 §3.1 `[🔔 sayı]`). */
export function unreadText(count: number): string {
  return count > 9 ? '9+' : String(count);
}

/**
 * Sayaç rozeti (koro-design `koro-sayac`, WEB-107): simgenin köşesinde (üst çubuk zili, alt çubuk Bildirimler) ya da
 * satır sonunda (`inline`, hesap menüsünde Mesajlar). Mor zemin + beyaz yazı, zeminden 2 px halkayla ayrılır; limon
 * kullanılmaz (limon yalnız "seçili"). Süs: sayı ekran okuyucuya bağlantının adında ya da yanındaki gizli metinde
 * söylenir.
 */
export function UnreadDot({
  count,
  inline = false,
  className,
}: {
  count: number;
  inline?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-koro-mor px-[5px] text-xs leading-5 font-bold text-koro-mor-ustu tabular-nums',
        inline ? 'ml-auto' : 'ring-2 ring-background',
        className,
      )}
    >
      {unreadText(count)}
    </span>
  );
}

/**
 * Üst çubuk zili (koro-design `koro-ust-cubuk__zil`): bildirimler sayfasına bağlantı, köşede okunmamış sayısı.
 * Bağlantının adı sayıyı da söyler (`label`: "Bildirimler, 3 okunmamış").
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
    <Link href={href} aria-label={label} className={cn(siteIconButtonClass, className)}>
      <BellIcon aria-hidden="true" />
      {count > 0 ? <UnreadDot count={count} className="absolute top-0.5 right-0" /> : null}
    </Link>
  );
}
