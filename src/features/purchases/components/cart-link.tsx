'use client';

import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { orgPanelPaths } from '@/lib/routes';

import { CART_MAX_LINES } from '../cart/model';
import { useCart } from '../cart/store';

/** Sepet doluysa sepete bağlantı (kalem sayısıyla; WEB-023). Katalog ve teklif sayfasında; boş sepette yok. */
export function CartLink({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('purchases.cart');
  const { cart } = useCart({ orgId, userId });
  if (cart.lines.length === 0) return null;
  return (
    <p>
      <Link href={orgPanelPaths('company', orgId).company.cart}>
        {t('goToCart', { count: cart.lines.length, max: CART_MAX_LINES })}
      </Link>
    </p>
  );
}
