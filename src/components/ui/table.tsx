import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Duyarlı tablo (WEB-048; tablo → mobil kart kalıbı). Tek DOM: geniş ekranda (`md` ≥ 768 px) gerçek tablo; dar
 * ekranda her satır bir kart, her hücre "etiket: değer" satırı olur, başlık satırı yalnız ekran okuyucuya kalır.
 * Hücre etiketi `label` ile verilir (`data-label` → CSS `::before`; ekran okuyucu tablo düzeninde sütun başlığını
 * okur, kart düzeninde etiket görsel kalır). Yatay kaydırma yok: 360 px'de içerik sarar.
 *
 * Tablo görünümü `tablo:` varyantındadır (`globals.css`): sütun en uzun kelimesinden dar olmaz, kelime ve sayı
 * bölünmez (WEB-206). Dar bir kartın içindeki tablo `data-tablo-kap` + `@container/tablo` kabıyla kartın genişliğine
 * bakar. Sütunlar 1024 px'te (kenar çubuğu açık, içerik ~720 px) sığmıyorsa ikincil sütun `tablo:max-xl:hidden` ile
 * gizlenir, bilgisi başlığın altına yazılır (`PostResultsTable`).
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
        'mb-4 block w-full text-sm tablo:table tablo:border-collapse',
        'tablo:panel:border-separate tablo:panel:border-spacing-0 tablo:panel:rounded-2xl tablo:panel:shadow-[inset_0_0_0_1px_var(--border)]',
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ComponentProps<'thead'>) {
  return (
    <thead
      className={cn('sr-only tablo:not-sr-only tablo:table-header-group', className)}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return (
    <tbody
      className={cn('flex flex-col gap-3 tablo:table-row-group tablo:gap-0', className)}
      {...props}
    />
  );
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'flex flex-col gap-1 rounded-lg border bg-card p-3 tablo:table-row tablo:rounded-none tablo:border-0 tablo:border-b tablo:bg-transparent tablo:p-0 tablo:panel:hover:bg-muted/60',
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
        'tablo:panel:h-10 tablo:panel:border-b-0 tablo:panel:bg-muted tablo:panel:py-0 tablo:panel:align-middle tablo:panel:text-xs tablo:panel:leading-4 tablo:panel:whitespace-nowrap tablo:panel:first:rounded-tl-2xl tablo:panel:last:rounded-tr-2xl',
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
        'block min-w-0 tablo:table-cell tablo:wrap-break-word tablo:px-3 tablo:py-2 tablo:align-top',
        'tablo:panel:h-14 tablo:panel:border-t tablo:panel:align-middle',
        label &&
          'before:mr-2 before:font-medium before:text-muted-foreground before:content-[attr(data-label)] tablo:before:content-none',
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
        'block min-w-0 text-start font-semibold tablo:table-cell tablo:min-w-32 tablo:wrap-break-word tablo:px-3 tablo:py-2 tablo:align-top',
        'tablo:panel:h-14 tablo:panel:border-t tablo:panel:align-middle',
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
        'mb-2 block text-start text-sm text-muted-foreground tablo:table-caption',
        className,
      )}
      {...props}
    />
  );
}
