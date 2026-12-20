'use client';

import { type ReactNode, useEffect, useRef } from 'react';

/** Kısmen görünen çipe Tab ile varınca iki kenarı ve odak halkası da şeridin içinde kalsın. */
export function FilterChipRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Filtre değişince form yeniden kurulur. Yazı tipi yerleşince yalnız şeridi kaydır,
  // bu arada kullanıcı şeridi kaydırmış ya da odağı taşımışsa konumunu koru.
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    void document.fonts?.ready.then(() => {
      if (!row.isConnected || row.scrollLeft || row.contains(document.activeElement)) return;
      const selected = row.querySelector('[aria-current="true"]');
      if (!selected) return;
      const bounds = row.getBoundingClientRect();
      const chip = selected.getBoundingClientRect();
      if (chip.right > bounds.right) {
        row.scrollLeft = chip.left - bounds.left - (bounds.width - chip.width) / 2;
      }
    });
  }, []);

  return (
    <div
      ref={ref}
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
