import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Panelde P2 durum çipinin ölçüsü ve çerçevesi, sitede dolgu (WEB-155).
 * Anlam yalnız renkte kalmaz: rozet metni durumu söyler (WCAG 1.4.1).
 */
export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap panel:min-h-6 panel:max-w-full panel:shrink panel:whitespace-normal [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground panel:border-primary panel:bg-card panel:text-primary',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground panel:border-input panel:bg-muted panel:text-foreground',
        outline: 'border-border text-foreground panel:border-input',
        success:
          'border-transparent bg-success text-success-foreground panel:border-success panel:bg-card panel:text-success',
        warning:
          'border-transparent bg-warning text-warning-foreground panel:border-warning-foreground/50',
        destructive:
          'border-transparent bg-destructive text-destructive-foreground panel:border-destructive panel:bg-card panel:text-destructive',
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
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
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
