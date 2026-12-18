import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Ad–değer listesi (`<dl>`, WEB-048b): dar ekranda ad üstte değer altta, `sm` ve üstünde iki sütun. `<dt>`/`<dd>`
 * çocukları sınıfsız yazılır; görünüm buradan gelir. Satır sarmalayıcı `<div>` (dt+dd grubu) ızgarada görünmez
 * (`display: contents`). Panelde hemen önündeki not ya da rozetle arasında 8 px kalır (kart içi `p` boşluksuzdur).
 */
export function DescriptionList({ className, ...props }: ComponentProps<'dl'>) {
  return (
    <dl
      className={cn(
        'mb-4 grid gap-x-6 gap-y-1 sm:grid-cols-[minmax(8rem,14rem)_minmax(0,1fr)] sm:gap-y-2 [&_dd]:mb-2 [&_dd]:min-w-0 sm:[&_dd]:mb-0 [&_dt]:font-medium [&_dt]:text-muted-foreground [&>div]:contents panel:[:is(p,span)+&]:mt-2',
        className,
      )}
      {...props}
    />
  );
}
