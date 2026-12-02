'use client';

import {
  ArchiveIcon,
  CopyIcon,
  InfoIcon,
  LayoutDashboardIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  UsersIcon,
  BuildingIcon,
  RssIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useId, useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useHydrated } from '@/components/forms/client-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
  useCommandLabels,
  useCommandShortcut,
} from '@/components/ui/command';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DescriptionList } from '@/components/ui/description-list';

import { SAMPLE_SOURCES } from './sample-data';

/** Katman bileşenleri: diyalog, onay penceresi, yan panel, menü, açılır kutu, ipucu, komut paleti, bildirim. */
export function OverlayDemos() {
  const t = useTranslations('componentPreview');
  const tUi = useTranslations('ui');
  const nameId = useId();
  const universityId = useId();
  const statusId = useId();
  const mineId = useId();
  const [showArchived, setShowArchived] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const toggle = useCallback(() => setPaletteOpen((open) => !open), []);
  useCommandShortcut(toggle);
  // e2e (`components.spec.ts`) ⌘K'ya basmadan önce bunu bekler: kısayol dinleyicisi bu bileşenin efektinde bağlanır;
  // kök düzendeki `Toaster` sayfa bölümünden önce hidrasyonunu bitirebilir, ona bakmak yetmez (WEB-106).
  const shortcutReady = useHydrated();
  const labels = useCommandLabels();
  const source = SAMPLE_SOURCES[0]!;

  const runCommand = (label: string) => {
    setPaletteOpen(false);
    toast.info(label);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Dialog>
        <DialogTrigger asChild>
          <Button>
            <PlusIcon aria-hidden="true" />
            {t('dialog.trigger')}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('dialog.title')}</DialogTitle>
            <DialogDescription>{t('dialog.description')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>{t('dialog.name')}</Label>
            <Input id={nameId} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={universityId}>{t('dialog.university')}</Label>
            <Input id={universityId} autoComplete="off" />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{t('dialog.cancel')}</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={() => toast.success(t('dialog.done'))}>{t('dialog.confirm')}</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline">{t('alert.trigger')}</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('alert.title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('alert.description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('alert.cancel')}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => toast.success(t('alert.done'))}>
              {t('alert.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline">{t('sheet.trigger')}</Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{source.name}</SheetTitle>
            <SheetDescription>{t('sheet.description')}</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <DescriptionList>
              <div>
                <dt>{t('table.kind')}</dt>
                <dd>{t(`table.kinds.${source.kind}`)}</dd>
              </div>
              <div>
                <dt>{t('table.status')}</dt>
                <dd>
                  <Badge variant="success">{t(`table.statuses.${source.status}`)}</Badge>
                </dd>
              </div>
              <div>
                <dt>{t('table.events')}</dt>
                <dd className="tabular-nums">{source.events}</dd>
              </div>
            </DescriptionList>
          </SheetBody>
          <SheetFooter>
            <Button onClick={() => toast.success(t('sheet.approve'))}>{t('sheet.approve')}</Button>
            <Button variant="outline" onClick={() => toast.info(t('sheet.reject'))}>
              {t('sheet.reject')}
            </Button>
            <Button variant="ghost" className="ml-auto">
              {t('sheet.skip')}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">{t('menu.trigger')}</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => toast.info(t('menu.edit'))}>
            <PencilIcon aria-hidden="true" />
            {t('menu.edit')}
            <DropdownMenuShortcut>E</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => toast.info(t('menu.duplicate'))}>
            <CopyIcon aria-hidden="true" />
            {t('menu.duplicate')}
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem checked={showArchived} onCheckedChange={setShowArchived}>
            {t('menu.showArchived')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => toast.error(t('menu.remove'))}>
            <Trash2Icon aria-hidden="true" />
            {t('menu.remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline">
            <SlidersHorizontalIcon aria-hidden="true" />
            {tUi('filter')}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={statusId}>{t('popover.status')}</Label>
            <NativeSelect id={statusId} defaultValue="">
              <NativeSelectOption value="">{t('popover.all')}</NativeSelectOption>
              <NativeSelectOption value="active">{t('table.statuses.active')}</NativeSelectOption>
              <NativeSelectOption value="paused">{t('table.statuses.paused')}</NativeSelectOption>
              <NativeSelectOption value="failed">{t('table.statuses.failed')}</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="flex items-center gap-3">
            <Checkbox id={mineId} />
            <Label htmlFor={mineId} className="font-normal">
              {t('popover.onlyMine')}
            </Label>
          </div>
        </PopoverContent>
      </Popover>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('tooltip.trigger')}>
            <InfoIcon aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('tooltip.content')}</TooltipContent>
      </Tooltip>

      <Button
        variant="outline"
        onClick={toggle}
        aria-keyshortcuts="Meta+K Control+K"
        data-shortcut-ready={shortcutReady ? '' : undefined}
      >
        <SearchIcon aria-hidden="true" />
        {t('command.trigger')}
        <kbd className="rounded-sm border px-1.5 text-xs font-medium text-muted-foreground">⌘K</kbd>
      </Button>
      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen} title={labels.title}>
        <CommandInput placeholder={labels.placeholder} />
        <CommandList>
          <CommandEmpty>{labels.empty}</CommandEmpty>
          <CommandGroup heading={t('command.pages')}>
            <CommandItem onSelect={() => runCommand(t('command.overview'))}>
              <LayoutDashboardIcon aria-hidden="true" />
              {t('command.overview')}
            </CommandItem>
            <CommandItem onSelect={() => runCommand(t('command.users'))}>
              <UsersIcon aria-hidden="true" />
              {t('command.users')}
            </CommandItem>
            <CommandItem onSelect={() => runCommand(t('command.orgs'))}>
              <BuildingIcon aria-hidden="true" />
              {t('command.orgs')}
            </CommandItem>
            <CommandItem onSelect={() => runCommand(t('command.sources'))}>
              <RssIcon aria-hidden="true" />
              {t('command.sources')}
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading={t('command.actions')}>
            <CommandItem onSelect={() => runCommand(t('command.runSource'))}>
              <RefreshCwIcon aria-hidden="true" />
              {t('command.runSource')}
            </CommandItem>
            <CommandItem onSelect={() => runCommand(t('command.addClub'))}>
              <PlusIcon aria-hidden="true" />
              {t('command.addClub')}
              <CommandShortcut>N</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      <Button
        variant="secondary"
        onClick={() =>
          toast.success(t('toast.successTitle'), {
            action: { label: t('toast.undo'), onClick: () => toast.info(t('toast.undo')) },
          })
        }
      >
        <ArchiveIcon aria-hidden="true" />
        {t('toast.success')}
      </Button>
      <Button variant="secondary" onClick={() => toast.info(t('toast.infoTitle'))}>
        {t('toast.info')}
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.error(t('toast.errorTitle'), {
            description: t('toast.errorDescription'),
            action: { label: t('toast.retry'), onClick: () => toast.dismiss() },
          })
        }
      >
        {t('toast.error')}
      </Button>
    </div>
  );
}
