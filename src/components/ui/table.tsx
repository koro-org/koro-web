import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Duyarlı tablo (WEB-048; tablo → mobil kart kalıbı). Tek DOM: geniş ekranda (`md` ≥ 768 px) gerçek tablo; dar
 * ekranda her satır bir kart, her hücre "etiket: değer" satırı olur, başlık satırı yalnız ekran okuyucuya kalır.
 * Hücre etiketi `label` ile verilir (`data-label` → CSS `::before`; ekran okuyucu tablo düzeninde sütun başlığını
 * okur, kart düzeninde etiket görsel kalır). Yatay kaydırma yok: 360 px'de içerik sarar.
 *
 * ```tsx
 * <Table>
 *   <TableHead><tr><TableHeader>Ad</TableHeader><TableHeader>Durum</TableHeader></tr></TableHead>
 *   <TableBody>
 *     <TableRow><TableCell label="Ad">…</TableCell><TableCell label="Durum">…</TableCell></TableRow>
 *   </TableBody>
 * </Table>
 * ```
 *
 * Panel yoğunluğunda (`data-density="panel"`, geniş ekran) prototipin `koro-tablo-kap` + `koro-tablo` görünümü: ince
 * çerçeveli 16 px köşeli kap, tonlu 12 px başlık satırı (40 px), hücre başına üst çizgi, 56 px satır (`p1-tablo-kap`),
 * üzerine gelince ton (WEB-121, WEB-142). Ayrık kenarlık modelinde satırın kendi çizgisi çizilmez; çizgi hücrelerdedir.
 */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <table
      className={cn(
        'mb-4 block w-full text-sm md:table md:border-collapse',
        'md:panel:border-separate md:panel:border-spacing-0 md:panel:rounded-2xl md:panel:shadow-[inset_0_0_0_1px_var(--border)]',
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ComponentProps<'thead'>) {
  return (
    <thead className={cn('sr-only md:not-sr-only md:table-header-group', className)} {...props} />
  );
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return (
    <tbody
      className={cn('flex flex-col gap-3 md:table-row-group md:gap-0', className)}
      {...props}
    />
  );
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'flex flex-col gap-1 rounded-lg border bg-card p-3 md:table-row md:rounded-none md:border-0 md:border-b md:bg-transparent md:p-0 md:panel:hover:bg-muted/60',
        className,
      )}
      {...props}
    />
  );
}

export function TableHeader({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn(
        'border-b px-3 py-2 text-start align-bottom font-semibold text-muted-foreground',
        'md:panel:h-10 md:panel:border-b-0 md:panel:bg-muted md:panel:py-0 md:panel:align-middle md:panel:text-xs md:panel:leading-4 md:panel:whitespace-nowrap md:panel:first:rounded-tl-2xl md:panel:last:rounded-tr-2xl',
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({
  className,
  label,
  ...props
}: ComponentProps<'td'> & {
  /** Dar ekrandaki kartta değerin önündeki etiket (sütun başlığıyla aynı metin). */ label?: string;
}) {
  return (
    <td
      data-label={label}
      className={cn(
        'block min-w-0 md:table-cell md:px-3 md:py-2 md:align-top',
        'md:panel:h-14 md:panel:border-t md:panel:align-middle',
        label &&
          'before:mr-2 before:font-medium before:text-muted-foreground before:content-[attr(data-label)] md:before:content-none',
        className,
      )}
      {...props}
    />
  );
}

/** Satır başlığı (`<th scope="row">`): kartın başlığı gibi kalın; geniş ekranda ilk hücre. */
export function TableRowHeader({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="row"
      className={cn(
        'block min-w-0 text-start font-semibold md:table-cell md:min-w-32 md:px-3 md:py-2 md:align-top',
        'md:panel:h-14 md:panel:border-t md:panel:align-middle',
        className,
      )}
      {...props}
    />
  );
}

/** Tablo başlığı (`<caption>`): tablonun üstünde, sola yaslı. */
export function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
  return (
    <caption
      className={cn(
        'mb-2 block text-start text-sm text-muted-foreground md:table-caption',
        className,
      )}
      {...props}
    />
  );
}
