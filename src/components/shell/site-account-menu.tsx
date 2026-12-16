'use client';

import { ChevronDownIcon } from 'lucide-react';

import { initials } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { useLogout } from '@/features/auth/components/logout-button';
import { Link } from '@/i18n/navigation';
import { FOLLOWS_PATH, MESSAGES_PATH, PROFILE_PATH, SETTINGS_PATH } from '@/lib/routes';

import { UnreadDot } from './site-unread';

export type SiteAccountMenuLabels = {
  /** Tetikleyicinin adı ("Hesap menüsü"). */
  trigger: string;
  profile: string;
  clubs: string;
  messages: string;
  settings: string;
  logout: string;
};

/**
 * Kişisel bağlantılar (koro-design `koro-hesap-menu__liste`): Profil · Kulüplerim · Mesajlar · Ayarlar. Adresler
 * bugünkü rota sabitleri (Q-98/Q-99: menü adı prototipten, URL bizim; `/kuluplerim` yeniden adlandırması WEB-111).
 */
const PERSONAL: readonly { key: keyof SiteAccountMenuLabels; href: string }[] = [
  { key: 'profile', href: PROFILE_PATH },
  { key: 'clubs', href: FOLLOWS_PATH },
  { key: 'messages', href: MESSAGES_PATH },
  { key: 'settings', href: SETTINGS_PATH },
];

/** Menü satırı (koro-design `koro-hesap-menu__liste a`): 44 px, simgesiz, üstünde ton. */
const ITEM_CLASS = 'min-h-11 rounded-[10px] px-3 text-base text-foreground focus:bg-muted';

/**
 * Hesap menüsü (koro-design S1 `koro-hesap-menu`, WEB-107): avatar (baş harfler) + aşağı ok düğmesi → ad (ve varsa
 * alt satır), kişisel bağlantılar, yetkiye göre panel bağlantıları (`panels`: `areaLinks` ipucu, yalnız
 * yönetim ya da platform rolü taşıyana; prototipte yok, kurum yöneticisinin panele tek girişi: koro-design#3 A3) ve
 * ayrı grupta Çıkış yap. Radix açılır menüsü
 * (içerik yalnız istemcide açılınca çizilir; CSP). Çıkış `useLogout` (`LogoutButton` ile aynı akış); hata toast'la.
 * Mesajlar sayacı yalnız `messagesUnread` verilirse (sözleşmede tek sayaç ucu yok; bugün çizilmez).
 */
export function SiteAccountMenu({
  name,
  subtitle,
  labels,
  panels,
  messagesUnread = 0,
}: {
  name: string;
  /** Adın altındaki ikincil satır (prototipte üniversite kısa adı); sözleşmede `getMe`'de yok, verilmezse çizilmez. */
  subtitle?: string;
  labels: SiteAccountMenuLabels;
  panels: readonly { href: string; label: string }[];
  messagesUnread?: number;
}) {
  const { logout, tk } = useLogout();
  const onLogout = async () => {
    const errorKey = await logout();
    if (errorKey) toast.error(tk(errorKey));
  };
  return (
    <DropdownMenu>
      {/* Ad içerikten (`sr-only`), `aria-label` değil: görünür baş harfler `aria-label`'da geçmeyince axe
          `label-content-name-mismatch` (WCAG 2.5.3) ihlali sayar; baş harfler süs (`aria-hidden`). */}
      <DropdownMenuTrigger className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 rounded-full px-1 text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <span
          aria-hidden="true"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold tracking-[0.01em] text-foreground"
        >
          {initials(name)}
        </span>
        <ChevronDownIcon aria-hidden="true" className="size-4" />
        <span className="sr-only">{labels.trigger}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="min-w-62 rounded-lg border-0 p-2 shadow-katman ring-1 ring-border"
      >
        <DropdownMenuLabel className="flex flex-col px-3 pt-2 pb-3 text-base font-normal text-foreground">
          <span className="truncate font-bold">{name}</span>
          {subtitle ? <span className="text-sm text-muted-foreground">{subtitle}</span> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="mx-0 my-0" />
        <DropdownMenuGroup className="py-1">
          {PERSONAL.map(({ key, href }) => (
            <DropdownMenuItem key={key} asChild className={ITEM_CLASS}>
              <Link href={href}>
                {labels[key]}
                {key === 'messages' && messagesUnread > 0 ? (
                  <UnreadDot count={messagesUnread} inline />
                ) : null}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {panels.length > 0 ? (
          <>
            <DropdownMenuSeparator className="mx-0 my-0" />
            <DropdownMenuGroup className="py-1">
              {panels.map((panel) => (
                <DropdownMenuItem key={panel.href} asChild className={ITEM_CLASS}>
                  <Link href={panel.href}>{panel.label}</Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        ) : null}
        <DropdownMenuSeparator className="mx-0 my-0" />
        <DropdownMenuGroup className="pt-1">
          <DropdownMenuItem className={ITEM_CLASS} onSelect={() => void onLogout()}>
            {labels.logout}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
