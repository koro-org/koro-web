'use client';

import { ChevronsUpDownIcon, LogOutIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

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
import { useKeyTranslator } from '@/lib/forms/key-translator';

/**
 * Panelin kullanıcı menüsü (07 §3.3 `UserMenu`; WEB-095): yan menünün dibinde ad, rol (ya da kurum rolü) ve
 * bağlantılar (Profil, Kişisel alan) + Çıkış. Yönetimdeki eski rol kartının yerine geçer. Daralmış menüde yalnız
 * baş harfler görünür, ad ekran okuyucuda kalır. Çıkış hatası kalıcı bildirimle (`toast.error`).
 */
export function PanelUserMenu({
  name,
  subtitle,
  links,
}: {
  name: string;
  subtitle?: string;
  links: readonly { href: string; label: string }[];
}) {
  const t = useTranslations('panel');
  const { tk } = useKeyTranslator();
  const { logout, isPending } = useLogout();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-md p-1.5 text-left hover:bg-background/70 group-data-[collapsed=true]/panel:justify-center"
        >
          <Avatar className="size-7">
            <AvatarFallback aria-hidden="true" className="text-xs">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-1 flex-col group-data-[collapsed=true]/panel:sr-only">
            <span className="truncate text-sm font-semibold">{name}</span>
            {subtitle ? (
              <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
            ) : null}
          </span>
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground group-data-[collapsed=true]/panel:hidden"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        {links.map((link) => (
          <DropdownMenuItem key={link.href} asChild>
            <Link href={link.href} className="text-foreground no-underline">
              {link.label}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          aria-disabled={isPending || undefined}
          onSelect={() => {
            void logout().then((key) => {
              if (key) toast.error(tk(key));
            });
          }}
        >
          <LogOutIcon aria-hidden="true" />
          {t('logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
