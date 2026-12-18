'use client';

import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ComponentProps, useId, useState } from 'react';

import { cn } from '@/lib/utils';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './command';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export type ComboboxOption = { value: string; label: string };

/**
 * Aramalı tek seçim (WEB-129; `Popover` + `Command`): 12'yi aşan seçenekte çip ya da düz liste yerine (koro-design#3
 * A17, A21; ör. 39 sektör). Düğme `combobox` rolündedir: adı `<label htmlFor>`'dan, değeri seçili metinden okunur; açılınca
 * odak arama kutusuna gelir, arama Türkçe harf ve aksan duyarsızdır (`commandFilter`), seçince kapanır ve odak düğmeye
 * döner. `empty` verilirse listenin başında seçimi kaldıran satır çıkar. Form alanı `ComboboxField`; JS'siz çalışması
 * gereken süzgeçte sunucu HTML'i `<select>`'tir (`SectorFilter`).
 */
export function Combobox({
  options,
  value,
  onChange,
  placeholder,
  empty,
  label,
  className,
  ...trigger
}: {
  options: readonly ComboboxOption[];
  /** Seçili değer; seçim yoksa boş metin. */
  value: string;
  onChange: (value: string) => void;
  /** Seçim yokken düğmede yazan metin; `empty` varsa o da bir seçimdir, soluk yazılmaz. */
  placeholder: string;
  /** Seçimi kaldıran satırın metni ("Tüm sektörler"); verilmezse satır yok. */
  empty?: string;
  /** Arama listesinin erişilebilir adı (alanın etiketi). */
  label: string;
} & Omit<ComponentProps<'button'>, 'value' | 'onChange' | 'type' | 'role' | 'children'>) {
  const t = useTranslations('ui');
  const [open, setOpen] = useState(false);
  const popupId = useId();
  const selected = options.find((option) => option.value === value);
  const pick = (next: string) => {
    setOpen(false);
    if (next !== value) onChange(next);
  };
  const row = (option: ComboboxOption) => (
    // Aynı adlı iki seçenek karışmasın diye cmdk değeri ad + kod; süzgeç ikisine de bakar.
    <CommandItem
      key={option.value}
      value={`${option.label} ${option.value}`}
      onSelect={() => pick(option.value)}
    >
      <span className="min-w-0 flex-1">{option.label}</span>
      {option.value === value ? (
        <CheckIcon aria-label={t('comboboxSelected')} className="text-primary" />
      ) : null}
    </CommandItem>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? popupId : undefined}
          // Düzen sınıfı sonda: `fieldClasses.control`'ün `block`'u `flex`'i ezip oku yazının altına düşürüyordu.
          className={cn(className, 'flex items-center justify-between gap-2 text-left')}
          {...trigger}
        >
          <span
            className={cn(
              'min-w-0 truncate',
              !selected && empty === undefined && 'text-muted-foreground',
            )}
          >
            {selected?.label ?? placeholder}
          </span>
          <ChevronDownIcon aria-hidden="true" className="size-4.5 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={popupId}
        aria-label={label}
        className="w-(--radix-popover-trigger-width) min-w-72 p-0"
      >
        <Command label={label}>
          <CommandInput placeholder={t('comboboxSearch')} />
          <CommandList>
            <CommandEmpty>{t('commandEmpty')}</CommandEmpty>
            <CommandGroup>
              {empty === undefined ? null : row({ value: '', label: empty })}
              {options.map(row)}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
