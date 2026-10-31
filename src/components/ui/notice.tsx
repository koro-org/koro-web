import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Sayfa içi uyarı kutusu (shadcn/ui `Alert` karşılığı). Rolü çağıran verir (`role="status"` / `"alert"`): duyurulup
 * duyurulmayacağı içeriğe bağlıdır, bileşen karar vermez.
 */
export const noticeVariants = cva('rounded-lg border px-4 py-3 text-sm', {
  variants: {
    variant: {
      info: 'border-border bg-muted text-foreground',
      warning: 'border-transparent bg-warning text-warning-foreground',
      success: 'border-success/40 bg-card text-success',
      destructive: 'border-destructive/40 bg-card text-destructive',
    },
  },
  defaultVariants: { variant: 'info' },
});

export function Notice({
  className,
  variant,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof noticeVariants>) {
  return <div className={cn(noticeVariants({ variant }), className)} {...props} />;
}
