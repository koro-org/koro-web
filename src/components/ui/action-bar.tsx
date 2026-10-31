import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Eylem satırı (WEB-048b): düğmeler/bağlantılar yan yana, dar ekranda sarar. Liste olarak yazılmış eylemlerde
 * (`<ul>`) sınıf olarak `actionBarClassName`, kap gerekiyorsa `ActionBar`.
 */
export const actionBarClassName = 'my-3 flex list-none flex-wrap items-center gap-2 p-0';

export function ActionBar({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn(actionBarClassName, className)} {...props} />;
}
