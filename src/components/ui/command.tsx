'use client';

import { Command as CommandPrimitive } from 'cmdk';
import { SearchIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog';

/**
 * Komut listesi (shadcn/ui `Command`, cmdk; WEB-093): ⌘K komut paleti (`CommandDialog`) ve `Popover` içinde
 * arama-seçici (combobox). Üç iş: sayfaya git, kayda git, eylem çalıştır; rolün göremediği komut listelenmez (menü
 * ipucuyla aynı kaynak, yetki yine Go'da).
 *
 * CSP: cmdk ekran okuyucu etiketini satır içi `style` ile basar. Bu yüzden `Command` yalnız istemcide açılan katmanda
 * (`CommandDialog`, `PopoverContent`) kullanılır, sunucuda çizilen sayfaya doğrudan konmaz.
 *
 * Arama Türkçe büyük/küçük harf ve aksan duyarsızdır (`commandFilter`: "istanbul" → "İstanbul", "sogut" → "Söğüt").
 */
export function normalizeSearch(value: string): string {
  return value
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .trim();
}

/** cmdk süzgeci: her arama sözcüğü değerde ya da anahtar sözcüklerde geçmeli; başta geçen önce gelir. */
export function commandFilter(value: string, search: string, keywords?: string[]): number {
  const needle = normalizeSearch(search);
  if (!needle) return 1;
  const haystack = normalizeSearch([value, ...(keywords ?? [])].join(' '));
  const words = needle.split(/\s+/);
  if (!words.every((word) => haystack.includes(word))) return 0;
  return haystack.startsWith(words[0]!) ? 1 : 0.5;
}

export function Command({
  className,
  filter = commandFilter,
  ...props
}: ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      filter={filter}
      className={cn(
        'flex size-full flex-col overflow-hidden rounded-[inherit] bg-popover text-popover-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** ⌘K / Ctrl+K komut paleti. Başlık ekran okuyucuya söylenir, görünmez. */
export function CommandDialog({
  title,
  filter,
  description,
  children,
  className,
  ...props
}: ComponentProps<typeof Dialog> & {
  title: string;
  filter?: ComponentProps<typeof Command>['filter'];
  description?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog {...props}>
      <DialogContent
        className={cn(
          'top-[12dvh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[18dvh]',
          className,
        )}
        showCloseButton={false}
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <Command label={title} filter={filter}>
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function CommandInput({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div data-slot="command-input-wrapper" className="flex items-center gap-3 border-b px-4">
      <SearchIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          'flex min-h-13 w-full bg-transparent py-3 text-base outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        'max-h-[min(24rem,60dvh)] scroll-py-1 overflow-x-hidden overflow-y-auto p-1',
        className,
      )}
      {...props}
    />
  );
}

export function CommandEmpty({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn('py-6 text-center text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export function CommandGroup({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        'overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

export function CommandSeparator({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  );
}

export function CommandItem({ className, ...props }: ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "relative flex min-h-11 cursor-default items-center gap-3 rounded-md px-3 py-2 text-sm outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-60 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function CommandShortcut({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="command-shortcut"
      aria-hidden="true"
      className={cn('ml-auto text-xs tracking-widest text-muted-foreground', className)}
      {...props}
    />
  );
}

/** ⌘K (macOS) / Ctrl+K kısayolu: paleti açar/kapatır. Yazı alanındayken de çalışır (Linear, Vercel gibi). */
export function useCommandShortcut(toggle: () => void, key = 'k') {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === key) {
        event.preventDefault();
        toggle();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [toggle, key]);
}

/** Paletin yer tutucu/boş metni için çeviriler (`ui.command*`). */
export function useCommandLabels() {
  const t = useTranslations('ui');
  return {
    title: t('commandTitle'),
    placeholder: t('commandPlaceholder'),
    empty: t('commandEmpty'),
  };
}
