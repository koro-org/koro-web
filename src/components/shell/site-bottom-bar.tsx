'use client';

import { BellIcon, CompassIcon, TicketIcon, UserIcon, type LucideIcon } from 'lucide-react';

import { DoluIkon, type DoluIkonAdi } from '@/components/koro/dolu-ikon';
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
  /** Seçili değilken çizgili lucide ikonu, seçiliyken aynı anlamın dolu çeşidi (`DoluIkon`). */
  icon: LucideIcon;
  filled: DoluIkonAdi;
};

/** Adresler bugünkü rota sabitleri (Q-98/Q-99; `/biletler` yeniden adlandırması WEB-110). */
const TABS: readonly Tab[] = [
  { key: 'discover', href: '/', icon: CompassIcon, filled: 'pusula' },
  { key: 'tickets', href: MY_EVENTS_PATH, icon: TicketIcon, filled: 'bilet' },
  { key: 'notifications', href: NOTIFICATIONS_PATH, icon: BellIcon, filled: 'zil' },
  { key: 'profile', href: PROFILE_PATH, icon: UserIcon, filled: 'kullanici' },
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
 * Telefon alt çubuğu (koro-design S1 `koro-site-alt-cubuk`, WEB-107): yalnız oturum açıkken ve 768 px altında. Keşfet ·
 * Biletler · Bildirimler · Profil. Seçili sekme `aria-current`, dolu ikon (`DoluIkon`), vurgu rengi, 700 ağırlık ve
 * altta 6 px limon nokta (renk tek başına değil). Sabit konumlu; sayfa sonunda içerik altında kalmasın diye önünde
 * aynı yükseklikte boşluk bırakır (`--s1-alt-cubuk`). Bildirim sayısı yalnız ipucu (Go'nun okunmamış listesi; 9'dan
 * fazlası "9+").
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
      <div
        aria-hidden="true"
        className="h-[calc(var(--s1-alt-cubuk)+env(safe-area-inset-bottom))] md:hidden"
      />
      {/* `data-site-bottom-bar`: etkinlik detayının yapışkan kayıt çubuğu bununla menünün üstüne çıkar (WEB-099). */}
      <nav
        data-site-bottom-bar=""
        aria-label={labels.label}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="m-0 grid list-none grid-cols-4 p-0">
          {TABS.map(({ key, href, icon: Icon, filled }) => {
            const showCount = key === 'notifications' && unread > 0;
            const selected = href === current;
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={selected ? (pathname === href ? 'page' : 'true') : undefined}
                  className="relative flex min-h-14 flex-col items-center justify-center gap-0.5 pb-1.5 text-xs font-semibold text-muted-foreground no-underline aria-[current]:font-bold aria-[current]:text-primary aria-[current]:after:absolute aria-[current]:after:bottom-0.5 aria-[current]:after:left-[calc(50%-3px)] aria-[current]:after:size-1.5 aria-[current]:after:rounded-full aria-[current]:after:bg-koro-limon aria-[current]:after:content-['']"
                >
                  <span className="relative inline-flex">
                    {selected ? (
                      <DoluIkon ad={filled} />
                    ) : (
                      <Icon aria-hidden="true" className="size-6" />
                    )}
                    {showCount ? (
                      <UnreadDot count={unread} className="absolute -top-1.5 -right-3 ring-card" />
                    ) : null}
                  </span>
                  <span>{labels[key]}</span>
                  {showCount && labels.unread ? (
                    <span className="sr-only">{labels.unread}</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
