'use client';

import { BellIcon, CompassIcon, TicketIcon, UserIcon, type LucideIcon } from 'lucide-react';

import { CLUBS_PATH, EVENTS_PATH, UNIVERSITIES_PATH } from '@/features/public/paths';
import { Link, usePathname } from '@/i18n/navigation';
import { MY_EVENTS_PATH, NOTIFICATIONS_PATH, PROFILE_PATH } from '@/lib/routes';

import { UnreadDot } from './site-unread';

export type SiteBottomBarLabels = {
  label: string;
  discover: string;
  tickets: string;
  notifications: string;
  profile: string;
  /** "3 okunmamış" (ekran okuyucu; rozetin yanında). */
  unread?: string;
};

type Tab = {
  key: Exclude<keyof SiteBottomBarLabels, 'label' | 'unread'>;
  href: string;
  icon: LucideIcon;
};

const TABS: readonly Tab[] = [
  { key: 'discover', href: '/', icon: CompassIcon },
  { key: 'tickets', href: MY_EVENTS_PATH, icon: TicketIcon },
  { key: 'notifications', href: NOTIFICATIONS_PATH, icon: BellIcon },
  { key: 'profile', href: PROFILE_PATH, icon: UserIcon },
];

/** Keşfet sekmesinin kapsadığı herkese açık bölümler (ana sayfa keşif sayfasıdır, 07 Ç-2). */
const DISCOVER_PREFIXES = [EVENTS_PATH, CLUBS_PATH, UNIVERSITIES_PATH];

function currentTab(pathname: string): string | undefined {
  if (pathname === '/') return '/';
  if (DISCOVER_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return '/';
  return TABS.map((tab) => tab.href)
    .filter((href) => href !== '/')
    .find((href) => pathname === href || pathname.startsWith(`${href}/`));
}

/**
 * Mobil alt çubuk (07 §3.1, Ç-2; WEB-094): yalnız oturum açıkken ve dar ekranda (< 768 px). Keşfet · Biletler ·
 * Bildirimler · Profil. Seçili sekme `aria-current`, 2,25 çizgi, 700 ağırlık ve limon nokta (renk tek başına değil).
 * Sabit konumlu; sayfa sonunda içeriğin altında kalmasın diye önünde aynı yükseklikte boşluk bırakır. Bildirim sayısı yalnız ipucu (Go'nun okunmamış listesi; 9'dan fazlası "9+").
 */
export function SiteBottomBar({
  labels,
  unread = 0,
}: {
  labels: SiteBottomBarLabels;
  unread?: number;
}) {
  const pathname = usePathname();
  const current = currentTab(pathname);
  return (
    <>
      {/* Alt çubuğun yüksekliği kadar boşluk: sayfa sonunda altbilginin son satırı çubuğun altında kalmaz. */}
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden" />
      {/* `data-site-bottom-bar`: etkinlik detayının yapışkan kayıt çubuğu bununla menünün üstüne çıkar (WEB-099). */}
      <nav
        data-site-bottom-bar=""
        aria-label={labels.label}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="m-0 grid list-none grid-cols-4 p-0">
          {TABS.map(({ key, href, icon: Icon }) => {
            const showCount = key === 'notifications' && unread > 0;
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={
                    href === current ? (pathname === href ? 'page' : 'true') : undefined
                  }
                  className="group relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 pt-1.5 pb-2 text-xs font-medium text-muted-foreground no-underline [&[aria-current]]:font-bold [&[aria-current]]:text-foreground"
                >
                  <span className="relative">
                    <Icon
                      aria-hidden="true"
                      className="size-6 group-[[aria-current]]:[stroke-width:2.25]"
                    />
                    {showCount ? (
                      <UnreadDot count={unread} className="absolute -top-1 -right-2" />
                    ) : null}
                  </span>
                  <span>{labels[key]}</span>
                  {showCount && labels.unread ? (
                    <span className="sr-only">{labels.unread}</span>
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 size-1.5 rounded-full bg-koro-limon opacity-0 group-[[aria-current]]:opacity-100"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
