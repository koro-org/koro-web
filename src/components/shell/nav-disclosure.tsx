'use client';

import { type ReactNode, useId, useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * Dar ekranda açılır menü (WEB-048): düğme (`aria-expanded` + `aria-controls`) içeriği açar/kapatır; geniş ekranda
 * (`breakpoint` ve üstü) düğme gizlenir, içerik hep görünür. İçerik her zaman DOM'da (sunucuda çizilir, yalnız
 * görünürlüğü değişir). Başka sayfaya geçince kendiliğinden kapanır (açıldığı yol saklanır; etki yok), Esc kapatır
 * ve odağı düğmeye döndürür. Satır içi stil ya da betik yok (CSP).
 */
const BREAKPOINT = {
  md: { button: 'md:hidden', panel: 'md:block' },
  lg: { button: 'lg:hidden', panel: 'lg:block' },
} as const;

export function NavDisclosure({
  label,
  breakpoint = 'md',
  className,
  panelClassName,
  children,
}: {
  /** Düğme metni (ör. "Menü", "Panel menüsü"). */
  label: string;
  breakpoint?: keyof typeof BREAKPOINT;
  className?: string;
  panelClassName?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === pathname;
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const bp = BREAKPOINT[breakpoint];
  return (
    <div
      className={className}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpenedAt(null);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpenedAt(open ? null : pathname)}
        className={cn(buttonVariants({ variant: 'outline' }), bp.button)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {open ? (
            <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
        {label}
      </button>
      <div id={panelId} className={cn(open ? 'block' : 'hidden', bp.panel, panelClassName)}>
        {children}
      </div>
    </div>
  );
}
