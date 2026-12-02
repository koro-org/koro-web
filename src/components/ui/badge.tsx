import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Durum rozeti (shadcn/ui `Badge`, WEB-048). Anlam yalnız renkte kalmaz: rozet metni durumu söyler (WCAG 1.4.1).
 */
export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'border-border text-foreground',
        success: 'border-transparent bg-success text-success-foreground',
        warning: 'border-transparent bg-warning text-warning-foreground',
        destructive: 'border-transparent bg-destructive text-destructive-foreground',
      },
    },
    defaultVariants: { variant: 'secondary' },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

/**
 * Go durum değerinin rozet tonu (yalnız görünüm; WEB-048b). Bilinen ortak adlar: olumlu (etkin, onaylı, katıldı),
 * bekleyen (onay/sıra bekliyor), olumsuz (reddedildi, iptal, süresi doldu); bilinmeyen değer nötr. Metni her zaman
 * çeviri verir; ton yalnız ek ipucudur.
 */
const SUCCESS = new Set([
  'active',
  'approved',
  'confirmed',
  'checked_in',
  'granted',
  'verified',
  'completed',
  'published',
  'accepted',
  'paid',
  'delivered',
]);
const WARNING = new Set([
  'pending',
  'waitlisted',
  'awaiting',
  'in_review',
  'processing',
  'draft',
  'open',
]);
const DESTRUCTIVE = new Set([
  'rejected',
  'cancelled',
  'canceled',
  'expired',
  'no_show',
  'revoked',
  'suspended',
  'failed',
]);

export function statusBadgeVariant(
  status: string,
): NonNullable<VariantProps<typeof badgeVariants>['variant']> {
  if (SUCCESS.has(status)) return 'success';
  if (WARNING.has(status)) return 'warning';
  if (DESTRUCTIVE.has(status)) return 'destructive';
  return 'outline';
}
