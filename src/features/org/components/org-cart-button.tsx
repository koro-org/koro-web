'use client';

import { ShoppingCartIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { YanPanel } from '@/components/koro/panel/yan-panel';
import { buttonVariants } from '@/components/ui/button';
import { SheetClose, SheetTrigger } from '@/components/ui/sheet';
import { useCart } from '@/features/purchases/cart/store';
import { Link } from '@/i18n/navigation';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Şirket panelinin üst çubuğundaki sepet simgesi (07 §3.3; WEB-096 → WEB-114 koro-design `paket.html`
 * `#sepet-cekmece`): sepet çekmecesini açar; kalem varsa sayısı rozette (tutar yok). Çekmecede satırlar (paket adı,
 * adet; tutar ve KDV sepet sayfasında Go önizlemesiyle) ve "Siparişi tamamla", boşken "Paketlere bak". Yalnız satın
 * alabilen rolde (`companyAdminHint`, `OrgShell`).
 */
export function OrgCartButton({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('org.shell');
  const tCart = useTranslations('purchases.cart');
  const tShell = useTranslations('koro.panelSayfa');
  const { cart } = useCart({ orgId, userId });
  const count = cart.lines.length;
  const paths = orgPanelPaths('company', orgId);
  return (
    <YanPanel
      title={t('cart')}
      trigger={
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label={count > 0 ? t('cartCount', { count }) : t('cart')}
            className={buttonVariants({ variant: 'ghost', size: 'icon-sm', className: 'relative' })}
          >
            <ShoppingCartIcon aria-hidden="true" />
            {count > 0 ? (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 min-w-4.5 rounded-full bg-primary px-1.5 text-[11px] leading-4.5 font-bold text-primary-foreground tabular-nums"
              >
                {count}
              </span>
            ) : null}
          </button>
        </SheetTrigger>
      }
      footer={
        <>
          <SheetClose asChild>
            <button
              type="button"
              autoFocus
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {tShell('close')}
            </button>
          </SheetClose>
          <SheetClose asChild>
            <Link
              href={count > 0 ? paths.company.cart : paths.offerings}
              className={buttonVariants({ size: 'sm' })}
            >
              {count > 0 ? tCart('drawer.checkout') : tCart('drawer.browse')}
            </Link>
          </SheetClose>
        </>
      }
    >
      {count > 0 ? (
        <>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {cart.lines.map((line) => (
              <li key={line.offeringId} className="flex flex-col gap-0.5 border-b pb-3">
                <span className="font-semibold">{line.title}</span>
                <span className={ikincilClassName}>
                  {tCart('drawer.quantity', { quantity: line.quantity })}
                </span>
              </li>
            ))}
          </ul>
          <p className={ikincilClassName}>{tCart('drawer.note')}</p>
        </>
      ) : (
        <>
          <p className="m-0">{tCart('drawer.empty')}</p>
          <p className={ikincilClassName}>{tCart('drawer.emptyHint')}</p>
        </>
      )}
    </YanPanel>
  );
}
