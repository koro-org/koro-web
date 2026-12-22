'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Yerinde açılan ikinci adım (onay formu, düzenleme formu): düğme yerine `children(close)` çizilir; kapanınca odak
 * düğmeye döner (`ReasonAction` ile aynı davranış, gövdesi gerekçeden fazlası olan formlar için). Yönetim paneli
 * (WEB-015) ve şirketin iade talebi formu (WEB-024) kullanır. Etiketinde kayıt adı geçen düğme `className` ile sarar
 * (`whitespace-normal`): geniş ekranda düğme etiketi tek satırdır, uzun ad düğmeden taşar (WEB-215).
 */

type State = 'closed' | 'open' | 'closing';

export function ToggleSection({
  label,
  destructive = false,
  className,
  children,
}: {
  label: string;
  destructive?: boolean;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [state, setState] = useState<State>('closed');
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state === 'closing') button.current?.focus();
  }, [state]);
  if (state !== 'open') {
    return (
      <button
        type="button"
        ref={button}
        className={cn(
          buttonVariants({ variant: destructive ? 'destructive' : 'outline' }),
          className,
        )}
        onClick={() => setState('open')}
      >
        {label}
      </button>
    );
  }
  return <>{children(() => setState('closing'))}</>;
}
