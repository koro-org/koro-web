'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';

import { CART_QUANTITY_MAX, CART_QUANTITY_MIN, cartQuantitySchema, findLine } from '../cart/model';
import { useCart } from '../cart/store';
import { CartLink } from './cart-link';

/**
 * Teklifi sepete koyma (WEB-023; teklif sayfası, şirket yöneticisi ipucunda): adet + "Sepete ekle". Teklif sepette
 * varsa adet yerinde güncellenir (Go aynı teklifi iki satırda kabul etmez), sepetten çıkarılabilir. İstek yok: sipariş
 * sepet sayfasında tek `createOrder` ile verilir. Sepet doluysa (`CART_MAX_LINES`) yeni teklif eklenmez.
 */
const schema = z.object({ quantity: cartQuantitySchema });

type Notice = 'added' | 'updated' | 'removed';

export function AddToCart({
  orgId,
  userId,
  offeringId,
  title,
  perBuyerLimit,
}: {
  orgId: string;
  /** Oturumdaki kullanıcı (sepetin sahibi; `OrgContext.userId`). */
  userId: string;
  offeringId: string;
  title: string;
  perBuyerLimit?: number;
}) {
  const t = useTranslations('purchases.cart');
  const { cart, put, remove } = useCart({ orgId, userId });
  const [notice, setNotice] = useState<Notice>();
  const line = findLine(cart, offeringId);
  return (
    <SectionCard aria-labelledby="cart-add-title">
      <h2 id="cart-add-title">{t('addTitle')}</h2>
      <p>{t('addIntro')}</p>
      {line ? <p>{t('inCart', { quantity: line.quantity })}</p> : null}
      <AddToCartForm
        // Sepete girince/çıkınca form o anki adetle yeniden kurulur.
        key={line ? 'in-cart' : 'not-in-cart'}
        initial={line?.quantity ?? String(CART_QUANTITY_MIN)}
        inCart={Boolean(line)}
        perBuyerLimit={perBuyerLimit}
        onAdd={(quantity) => {
          if (!put({ offeringId, title, quantity: String(quantity) })) {
            throw new FormMessageError('purchases.cart.full');
          }
          setNotice(line ? 'updated' : 'added');
        }}
      />
      {line ? (
        <button
          type="button"
          onClick={() => {
            remove(offeringId);
            setNotice('removed');
          }}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('remove')}
        </button>
      ) : null}
      <p role="status" className="text-sm font-medium text-success">
        {notice ? t(`notices.${notice}`) : null}
      </p>
      <CartLink orgId={orgId} userId={userId} />
    </SectionCard>
  );
}

function AddToCartForm({
  initial,
  inCart,
  perBuyerLimit,
  onAdd,
}: {
  initial: string;
  inCart: boolean;
  perBuyerLimit?: number;
  onAdd: (quantity: number) => void;
}) {
  const t = useTranslations('purchases.cart');
  const form = useApiForm(schema, { quantity: initial });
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
        hint={[
          t('quantityHint', { min: CART_QUANTITY_MIN, max: CART_QUANTITY_MAX }),
          perBuyerLimit ? t('perBuyerLimit', { count: perBuyerLimit }) : null,
        ]
          .filter(Boolean)
          .join(' ')}
        required
      />
      <SubmitButton>{inCart ? t('update') : t('add')}</SubmitButton>
    </ApiForm>
  );
}
