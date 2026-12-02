'use client';

import { PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, type ReactNode, useContext } from 'react';

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  useCommandLabels,
} from '@/components/ui/command';
import { useRouter } from '@/i18n/navigation';

import { PANEL_ICONS } from './panel-icons';
import {
  type PanelCommandEntry,
  pageCommands,
  type PanelNav,
  type PanelNavLink,
} from './panel-nav';

/**
 * Panelin ⌘K komut paleti (07 §5.1 `Command`; WEB-095): "sayfaya git" (menünün bütün öğeleri ve sekmeleri; menü
 * rol ipucuyla süzülmüş geldiği için rolün göremediği sayfa listelenmez), "eylem" (sayfaya giden eylemler) ve
 * çağıranın ek grupları (`extras`: ör. yönetimde "kayda git" aramaları). Seçim sayfaya gider ve paleti kapatır.
 */
const GoContext = createContext<(href: string) => void>(() => undefined);

/** Ek gruplar (`extras`) için: seçilen kaydın adresine git ve paleti kapat. */
export function usePanelCommandGo() {
  return useContext(GoContext);
}

export function PanelCommand({
  open,
  onOpenChange,
  nav,
  actions,
  extras,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nav: PanelNav;
  actions?: readonly PanelNavLink[];
  extras?: ReactNode;
}) {
  const t = useTranslations('panel');
  const labels = useCommandLabels();
  const router = useRouter();
  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={labels.title}>
      <CommandInput placeholder={labels.placeholder} />
      <CommandList>
        <CommandEmpty>{labels.empty}</CommandEmpty>
        <CommandGroup heading={t('commandPages')}>
          {pageCommands(nav).map((entry) => (
            <CommandEntry key={entry.key} entry={entry} onSelect={go} />
          ))}
        </CommandGroup>
        {actions && actions.length > 0 ? (
          <CommandGroup heading={t('commandActions')}>
            {actions.map((entry) => (
              <CommandEntry key={entry.key} entry={entry} onSelect={go} />
            ))}
          </CommandGroup>
        ) : null}
        <GoContext value={go}>{extras}</GoContext>
      </CommandList>
    </CommandDialog>
  );
}

function CommandEntry({
  entry,
  onSelect,
}: {
  entry: PanelCommandEntry;
  onSelect: (href: string) => void;
}) {
  const Icon = entry.icon ? PANEL_ICONS[entry.icon] : PlusIcon;
  return (
    <CommandItem
      value={`${entry.label} ${entry.key}`}
      keywords={entry.hint ? [entry.hint] : undefined}
      onSelect={() => onSelect(entry.href)}
    >
      <Icon aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{entry.label}</span>
      {entry.hint ? <span className="text-xs text-muted-foreground">{entry.hint}</span> : null}
    </CommandItem>
  );
}
