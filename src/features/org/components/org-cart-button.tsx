'use client';

import { ShoppingCartIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { useCart } from '@/features/purchases/cart/store';
import { Link } from '@/i18n/navigation';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Şirket panelinin üst çubuğundaki sepet simgesi (07 §3.3; WEB-096): sepete gider, sepette kalem varsa sayısını
 * gösterir (kalem sayısı; tutar yok). Sepet menüde öğe değildir. Yalnız satın alabilen rolde (`companyAdminHint`).
 */
export function OrgCartButton({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('org.shell');
  const { cart } = useCart({ orgId, userId });
  const count = cart.lines.length;
  return (
    <Link
      href={orgPanelPaths('company', orgId).company.cart}
      aria-label={count > 0 ? t('cartCount', { count }) : t('cart')}
      className={buttonVariants({ variant: 'ghost', size: 'icon-sm', className: 'relative' })}
    >
      <ShoppingCartIcon aria-hidden="true" />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 rounded-full bg-primary px-1.5 text-xs leading-5 font-semibold text-primary-foreground tabular-nums"
        >
          {count}
        </span>
      ) : null}
    </Link>
  );
}
