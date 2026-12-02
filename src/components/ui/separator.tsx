import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Ayırıcı çizgi (shadcn/ui `Separator`; WEB-093). Varsayılan süstür (`role="none"`); içerik grupları arasında anlam
 * taşıyorsa `decorative={false}` → `role="separator"`. Radix bağımlılığı gerekmez.
 */
export function Separator({
  className,
  orientation = 'horizontal',
  decorative = true,
  ...props
}: ComponentProps<'div'> & { orientation?: 'horizontal' | 'vertical'; decorative?: boolean }) {
  return (
    <div
      data-slot="separator"
      data-orientation={orientation}
      role={decorative ? 'none' : 'separator'}
      aria-orientation={!decorative && orientation === 'vertical' ? 'vertical' : undefined}
      className={cn(
        'shrink-0 bg-border',
        orientation === 'horizontal' ? 'h-px w-full' : 'h-full min-h-4 w-px self-stretch',
        className,
      )}
      {...props}
    />
  );
}
