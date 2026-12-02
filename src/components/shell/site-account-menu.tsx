'use client';

import {
  BuildingIcon,
  LogOutIcon,
  MessageSquareIcon,
  SettingsIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';

import { Avatar, AvatarFallback, initials } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { useLogout } from '@/features/auth/components/logout-button';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATH, FOLLOWS_PATH, MESSAGES_PATH, PROFILE_PATH, SETTINGS_PATH } from '@/lib/routes';

export type SiteAccountMenuLabels = {
  /** Tetikleyicinin adı ("Hesap menüsü"). */
  trigger: string;
  profile: string;
  clubs: string;
  messages: string;
  settings: string;
  logout: string;
};

/** Kişisel bağlantılar (07 §3.1 avatar menüsü): Profil · Kulüplerim · Mesajlar · Ayarlar. */
const PERSONAL: readonly { key: keyof SiteAccountMenuLabels; href: string; icon: LucideIcon }[] = [
  { key: 'profile', href: PROFILE_PATH, icon: UserIcon },
  { key: 'clubs', href: FOLLOWS_PATH, icon: UsersIcon },
  { key: 'messages', href: MESSAGES_PATH, icon: MessageSquareIcon },
  { key: 'settings', href: SETTINGS_PATH, icon: SettingsIcon },
];

/**
 * Hesap menüsü (07 §3.1, WEB-094): avatar düğmesi → ad, kişisel bağlantılar, yetkiye göre panel bağlantıları
 * (`panels`: `areaLinks` ipucu; eski üst çubuk alan değiştiricisinin yeri) ve çıkış. Radix açılır menüsü (içerik
 * yalnız istemcide açılınca çizilir; CSP). Çıkış `useLogout` (`LogoutButton` ile aynı akış); hata toast'la söylenir.
 */
export function SiteAccountMenu({
  name,
  labels,
  panels,
}: {
  name: string;
  labels: SiteAccountMenuLabels;
  panels: readonly { href: string; label: string }[];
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
      <DropdownMenuTrigger className="inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <Avatar className="size-9">
          <AvatarFallback aria-hidden="true">{initials(name)}</AvatarFallback>
        </Avatar>
        <span className="sr-only">{labels.trigger}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="truncate">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {PERSONAL.map(({ key, href, icon: Icon }) => (
          <DropdownMenuItem key={key} asChild>
            <Link href={href}>
              <Icon aria-hidden="true" />
              {labels[key]}
            </Link>
          </DropdownMenuItem>
        ))}
        {panels.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            {panels.map((panel) => {
              const Icon = panel.href === ADMIN_PATH ? ShieldIcon : BuildingIcon;
              return (
                <DropdownMenuItem key={panel.href} asChild>
                  <Link href={panel.href}>
                    <Icon aria-hidden="true" />
                    {panel.label}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void onLogout()}>
          <LogOutIcon aria-hidden="true" />
          {labels.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
