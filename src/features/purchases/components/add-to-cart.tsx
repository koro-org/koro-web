'use client';

import { CircleCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { Link } from '@/i18n/navigation';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';
import { orgPanelPaths } from '@/lib/routes';

import { CART_QUANTITY_MIN, findLine } from '../cart/model';
import { cartQuantitySchema } from '../cart/order-schema';
import { useCart } from '../cart/store';

/**
 * Paketi sepete koyma (WEB-023 → WEB-114 koro-design `paket.html` sağ kart; şirket yöneticisi ipucunda): "Adet" +
 * "Sepete ekle". İstek yok: sipariş sepet sayfasında tek `createOrder` ile verilir; sepet doluysa (`CART_MAX_LINES`)
 * yeni paket eklenmez. Paket sepetteyse "Sepete eklendi" + "Sepete git" (adet ve çıkarma sepet sayfasında). Satış
 * kapalıysa (`closedReason`: tükendi, satış bitti, kayıt incelemede) düğme kapalıdır ve neden yanında yazar.
 */
const schema = z.object({ quantity: cartQuantitySchema });

export function AddToCart({
  orgId,
  userId,
  offeringId,
  title,
  perBuyerLimit,
  closedReason,
}: {
  orgId: string;
  /** Oturumdaki kullanıcı (sepetin sahibi; `OrgContext.userId`). */
  userId: string;
  offeringId: string;
  title: string;
  perBuyerLimit?: number;
  closedReason?: string;
}) {
  const t = useTranslations('purchases.cart');
  const { cart, put } = useCart({ orgId, userId });
  const line = findLine(cart, offeringId);
  if (line) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="m-0 inline-flex items-center gap-2 font-semibold text-success">
          <CircleCheckIcon aria-hidden="true" className="size-4.5" />
          {t('added')}
        </p>
        <Link
          href={orgPanelPaths('company', orgId).company.cart}
          className={buttonVariants({ size: 'sm' })}
        >
          {t('goToCartShort')}
        </Link>
      </div>
    );
  }
  if (closedReason) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled
          aria-describedby="sepete-ekle-neden"
          className={buttonVariants({ size: 'sm' })}
        >
          {t('add')}
        </button>
        <p id="sepete-ekle-neden" className={`${ikincilClassName} basis-full`}>
          {closedReason}
        </p>
      </div>
    );
  }
  return (
    <AddToCartForm
      perBuyerLimit={perBuyerLimit}
      onAdd={(quantity) => {
        if (!put({ offeringId, title, quantity: String(quantity) })) {
          throw new FormMessageError('purchases.cart.full');
        }
        toast.success(t('notices.added'));
      }}
    />
  );
}

function AddToCartForm({
  perBuyerLimit,
  onAdd,
}: {
  perBuyerLimit?: number;
  onAdd: (quantity: number) => void;
}) {
  const t = useTranslations('purchases.cart');
  const form = useApiForm(schema, { quantity: String(CART_QUANTITY_MIN) });
  return (
    <ApiForm
      id="cart-add"
      form={form}
      labels={{ quantity: t('quantity') }}
      submit={async ({ quantity }) => onAdd(quantity)}
    >
      <TextField
        name="quantity"
        type="number"
        inputMode="numeric"
        step={1}
        hint={perBuyerLimit ? t('perBuyerLimit', { count: perBuyerLimit }) : undefined}
        required
      />
      <SubmitButton>{t('add')}</SubmitButton>
    </ApiForm>
  );
}
