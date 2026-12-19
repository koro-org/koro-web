'use client';

import type { ReactNode } from 'react';

/** Kısmen görünen çipe Tab ile varınca iki kenarı ve odak halkası da şeridin içinde kalsın. */
export function FilterChipRow({ children }: { children: ReactNode }) {
  return (
    <div
      className="-mx-(--kenar) -my-0.5 flex min-w-0 flex-nowrap gap-2.5 overflow-x-auto scroll-px-(--kenar) px-(--kenar) py-1.5 [scrollbar-width:none] md:-mx-0.5 md:flex-wrap md:px-1.5 lg:shrink-0"
      onFocus={({ currentTarget, target }) => {
        if (
          currentTarget.scrollWidth > currentTarget.clientWidth &&
          target.matches(':focus-visible')
        ) {
          target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        }
      }}
    >
      {children}
    </div>
  );
}
