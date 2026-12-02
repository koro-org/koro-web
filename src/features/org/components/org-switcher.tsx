'use client';

import { ArrowLeftIcon, CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PublicImage } from '@/features/public/components/public-image';
import { useRouter } from '@/i18n/navigation';
import type { PanelKind } from '@/lib/routes';

/** Seçicide arama kutusu bu sayıdan fazla kurumda görünür (07 §3.3). */
export const SWITCHER_SEARCH_FROM = 5;

export type SwitcherOrg = { orgId: string; name: string; href: string };
export type SwitcherGroup = { kind: PanelKind; orgs: readonly SwitcherOrg[] };

/**
 * Kurum seçici (07 §3.3 `KurumSecici`; WEB-096): yan menünün tepesinde kurumun logosu ve adı hep görünür (menü
 * daralınca yalnız logo; ad ekran okuyucuda kalır). Açılınca yönettiğin kurumlar türe göre gruplu (Kulüplerim,
 * Şirketlerim, Üniversitelerim), 5'ten fazlasında arama ve ayrı satırda "Kişisel alana dön". Liste yalnız gezinme
 * kolaylığıdır; panel açılınca karar yine Go'nun.
 */
export function OrgSwitcher({
  current,
  groups,
  personalHref,
}: {
  current: { orgId: string; name: string; kind: PanelKind; logo?: string };
  groups: readonly SwitcherGroup[];
  personalHref: string;
}) {
  const t = useTranslations('org.switcher');
  const tKinds = useTranslations('org.kinds');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const total = groups.flatMap((group) => group.orgs).length;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('trigger', { name: current.name })}
          className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-md p-1.5 text-left hover:bg-background/70 group-data-[collapsed=true]/panel:justify-center"
        >
          <OrgMark name={current.name} logo={current.logo} />
          <span className="flex min-w-0 flex-1 flex-col group-data-[collapsed=true]/panel:sr-only">
            <span className="truncate text-sm leading-5 font-semibold">{current.name}</span>
            <span className="truncate text-xs leading-4 text-muted-foreground">
              {tKinds(current.kind)}
            </span>
          </span>
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground group-data-[collapsed=true]/panel:hidden"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0">
        <Command label={t('label')}>
          {total > SWITCHER_SEARCH_FROM ? <CommandInput placeholder={t('search')} /> : null}
          <CommandList>
            <CommandEmpty>{t('empty')}</CommandEmpty>
            {groups.map((group) =>
              group.orgs.length > 0 ? (
                <CommandGroup key={group.kind} heading={t(`groups.${group.kind}`)}>
                  {group.orgs.map((org) => (
                    <CommandItem
                      key={org.orgId}
                      value={`${org.name} ${org.orgId}`}
                      onSelect={() => go(org.href)}
                    >
                      <span className="min-w-0 flex-1 truncate">{org.name}</span>
                      {org.orgId === current.orgId ? (
                        <CheckIcon aria-label={t('current')} className="text-primary" />
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null,
            )}
            {total > 0 ? <CommandSeparator alwaysRender /> : null}
            <CommandGroup forceMount>
              <CommandItem value="personal" forceMount onSelect={() => go(personalHref)}>
                <ArrowLeftIcon aria-hidden="true" />
                {t('personal')}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Kurumun işareti: public logo (24 px) ya da adın baş harfi. */
function OrgMark({ name, logo }: { name: string; logo?: string }) {
  if (logo) {
    return <PublicImage src={logo} alt="" className="size-7 shrink-0 rounded-md object-cover" />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground"
    >
      {name.trim().slice(0, 1).toLocaleUpperCase('tr')}
    </span>
  );
}
