'use client';

import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/** Klavye ve dokunmatik ekran için. Karar ve erişim uyarıları ilgili işlemde görünür kalır. */
export function AdminPageHelp({ title, children }: { title: string; children: string }) {
  const t = useTranslations('admin.common');
  const label = t('pageHelp', { title });
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={label}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground lg:size-9"
      >
        <Info aria-hidden="true" className="size-5" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label} className="text-sm leading-6">
        {children}
      </PopoverContent>
    </Popover>
  );
}
