'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useFormContext, useFormState } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm, fieldErrorKey, fieldId } from '@/components/forms/api-form';
import { SelectField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Link } from '@/i18n/navigation';
import { getOffering } from '@/lib/api/generated/endpoints/catalog/catalog';
import { createOrder } from '@/lib/api/generated/endpoints/orders/orders';
import type { OrderDTO } from '@/lib/api/generated/model';
import { CreateOrderBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatMoney, formatRateBp } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

import {
  CART_MAX_LINES,
  CART_QUANTITY_MAX,
  CART_QUANTITY_MIN,
  type CartLine,
  cartOrderLinesSchema,
  toOrderLineInputs,
} from '../cart/model';
import { useCart } from '../cart/store';
import { PlacedOrders } from './placed-orders';

/**
 * Sepetten sipariş (WEB-023; Q-25/Q-28, BE-131): sepetin bütün satırları **tek** `createOrder` isteğiyle, şirketin
 * doğrulanmış fatura bilgisine (alıcı tarafı) gider. Go fiyatı, KDV'yi, tevkifatı, komisyonu yürürlükteki politikadan
 * hesaplar, stoğu bütün satırlar için atomik ayırır (biri reddedilirse hiçbiri yerleşmez) ve kalemleri para modeline
 * göre siparişlere böler (`PlacedOrders`).
 *
 * Para önlemleri:
 * - **Toplam yok.** Satırda yalnız Go'dan taze okunan birim fiyat ve KDV oranı (`getOffering`, ham istek, önbelleksiz);
 *   istemci satır tutarı ya da sepet toplamı hesaplamaz, kesin tutar yalnız yanıttan.
 * - **Tek `Idempotency-Key` sepet başına** (`useIdempotencyKeeper`: anahtar gövdeye bağlı). Sepet ve fatura bilgisi
 *   değişmeden yeniden deneme aynı anahtarı taşır (Go ilk yanıtı yeniden oynatır, çift sipariş olmaz); sepet değişince
 *   yeni anahtar. Başarıda anahtar ve sepet sıfırlanır.
 * - **Sonucu bilinmeyen deneme:** yanıt alınamazsa (ağ hatası, 5xx) sipariş oluşmuş olabilir; uyarı sepeti
 *   değiştirmeden yeniden denemeyi (aynı anahtar) ya da siparişlere bakmayı söyler.
 * - Gönderim sürerken sepet düzenlenemez (gönderilenle ekrandaki ayrışmasın).
 * - Satır reddi (BE-131): `errors[].location = body.lines[<i>].offering_id` → o satırın hatası (`ApiForm`, etiket
 *   `lines.<i>`); hata özetindeki bağlantı satırın adet girdisine gider. Sepet değişince eski ret silinir.
 */
const FORM_ID = 'cart';
const B = CreateOrderBody.shape;
const schema = z.object({ buyer_party_id: B.buyer_party_id, lines: cartOrderLinesSchema });

type BuyerPartyOption = { partyId: string; title: string };

/** Yanıtı alınamayan deneme: istek Go'ya ulaşmış ve sipariş oluşmuş olabilir. */
function outcomeUnknown(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500;
}

export function CartCheckout({
  orgId,
  parties,
}: {
  orgId: string;
  /** Şirketin doğrulanmış alıcı fatura bilgileri (ipucu; Go `orders.buyer_party_required` ile yine denetler). */
  parties: readonly BuyerPartyOption[];
}) {
  const t = useTranslations('purchases.cart');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const { cart, setQuantity, remove, clear } = useCart(orgId);
  const [placed, setPlaced] = useState<OrderDTO[]>();
  const [uncertain, setUncertain] = useState(false);
  const paths = orgPanelPaths('company', orgId);
  const form = useApiForm(schema, {
    buyer_party_id: parties.length === 1 ? parties[0]!.partyId : '',
    lines: [],
  });
  const lines = useMemo(() => toOrderLineInputs(cart), [cart]);

  // Formun `lines` değeri sepetin kendisidir; sepet değişince eski doğrulama/ret hataları geçersizdir.
  useEffect(() => {
    form.setValue('lines', lines);
    form.clearErrors('lines');
    form.clearErrors('root.server');
  }, [form, lines]);

  if (placed) return <PlacedOrders orgId={orgId} orders={placed} />;

  const labels = {
    ...(Object.fromEntries(
      cart.lines.map((line, i) => [`lines.${i}`, t('lineLabel', { title: line.title })]),
    ) as Record<`lines.${number}`, string>),
    buyer_party_id: t('party'),
  };
  return (
    <section aria-labelledby="cart-title">
      <h2 id="cart-title">{t('linesTitle', { count: cart.lines.length, max: CART_MAX_LINES })}</h2>
      <p>{t('memoryNote')}</p>
      {uncertain ? (
        <p role="status">
          {t('unknownOutcome')} <Link href={paths.company.orders}>{t('allOrders')}</Link>
        </p>
      ) : null}
      {cart.lines.length === 0 ? (
        <p>
          {t('empty')} <Link href={paths.offerings}>{t('catalogLink')}</Link>
        </p>
      ) : (
        <ApiForm
          id={FORM_ID}
          form={form}
          labels={labels}
          submit={(values) =>
            guard(async () => {
              const body = { buyer_party_id: values.buyer_party_id, lines: values.lines };
              try {
                return okData(
                  await createOrder(orgId, body, { headers: idempotency.headers(body) }),
                );
              } catch (error) {
                if (outcomeUnknown(error)) setUncertain(true);
                throw error;
              }
            })
          }
          onSuccess={(result) => {
            idempotency.reset();
            clear();
            setUncertain(false);
            setPlaced(result.orders);
          }}
        >
          <ol>
            {cart.lines.map((line, i) => (
              <li key={line.offeringId}>
                <CartLineItem
                  orgId={orgId}
                  index={i}
                  line={line}
                  onQuantity={(quantity) => setQuantity(line.offeringId, quantity)}
                  onRemove={() => remove(line.offeringId)}
                />
              </li>
            ))}
          </ol>
          <p>{t('totalNote')}</p>
          {parties.length === 0 ? (
            <p>
              {t('noParty')} <Link href={paths.legalParties}>{t('partiesLink')}</Link>
            </p>
          ) : null}
          <SelectField
            name="buyer_party_id"
            empty={t('chooseParty')}
            options={parties.map((p) => ({ value: p.partyId, label: p.title }))}
            hint={t('partyHint')}
            required
          />
          <p>{t('paymentNote')}</p>
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      )}
    </section>
  );
}

/**
 * Sepet satırı: teklif (bağlantı), Go'dan taze birim fiyat, adet girdisi, çıkarma. Satırın hatası (Go reddi ya da adet
 * doğrulaması) formun `lines.<i>` alanından okunur; girdinin kimliği hata özetinin bağlantısıyla aynı.
 */
function CartLineItem({
  orgId,
  index,
  line,
  onQuantity,
  onRemove,
}: {
  orgId: string;
  index: number;
  line: CartLine;
  onQuantity: (quantity: string) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('purchases.cart');
  const { tk } = useKeyTranslator();
  const { control } = useFormContext();
  const name = `lines.${index}`;
  const { errors, isSubmitting } = useFormState({ control });
  const errorKey = fieldErrorKey(errors, name);
  const inputId = fieldId(FORM_ID, name);
  const titleId = `${inputId}-title`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const paths = orgPanelPaths('company', orgId);
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>
        <Link href={paths.offering(line.offeringId)}>{line.title}</Link>
      </h3>
      <LineOffering offeringId={line.offeringId} />
      {errorKey ? <p id={errorId}>{tk(errorKey)}</p> : null}
      <label htmlFor={inputId}>{t('quantity')}</label>
      <p id={hintId}>{t('quantityHint', { min: CART_QUANTITY_MIN, max: CART_QUANTITY_MAX })}</p>
      <input
        id={inputId}
        type="number"
        inputMode="numeric"
        min={CART_QUANTITY_MIN}
        max={CART_QUANTITY_MAX}
        step={1}
        required
        value={line.quantity}
        onChange={(event) => onQuantity(event.target.value)}
        readOnly={isSubmitting}
        aria-invalid={errorKey ? true : undefined}
        aria-describedby={errorKey ? `${hintId} ${errorId}` : hintId}
      />
      <button
        type="button"
        onClick={onRemove}
        aria-disabled={isSubmitting || undefined}
        disabled={isSubmitting}
        aria-describedby={titleId}
      >
        {t('remove')}
      </button>
    </article>
  );
}

/**
 * Satırın teklifi Go'dan taze okunur (`getOffering`, ham istek, `NO_STORE`, bileşen belleğinde): satıcı, KDV hariç birim
 * fiyat + KDV oranı, alıcı ödüyorsa Go'nun birim başına tahmini platform ücreti, stok ve şirket başına sınır. Satışta
 * değilse uyarı (ipucu; karar Go'nun). Tutar sepete yazılmaz.
 */
function LineOffering({ offeringId }: { offeringId: string }) {
  const t = useTranslations('purchases.cart');
  const tCatalog = useTranslations('purchases.catalog');
  const tForms = useTranslations('forms');
  const read = useEphemeralRead(offeringId, async (signal) =>
    okData(await getOffering(offeringId, { ...NO_STORE, signal })),
  );
  if (read.isPending) return <p>{tForms('loading')}</p>;
  if (read.isError) {
    return read.error instanceof ApiError && read.error.status === 404 ? (
      <p>{t('lineMissing')}</p>
    ) : (
      <p>
        {t('lineReadError')}{' '}
        <button type="button" onClick={read.refetch}>
          {t('retry')}
        </button>
      </p>
    );
  }
  const o = read.data!;
  return (
    <>
      <p>{t('seller', { name: o.seller.name })}</p>
      <p>
        {tCatalog('unitPrice', {
          price: formatMoney(o.unit_price_amount, o.currency),
          vat: formatRateBp(o.vat_rate_bp),
        })}
      </p>
      {o.buyer_fee_amount !== undefined ? (
        <p>{t('buyerFee', { amount: formatMoney(o.buyer_fee_amount, o.currency) })}</p>
      ) : null}
      <p>
        {o.quantity_remaining === null
          ? tCatalog('unlimited')
          : tCatalog('remaining', { count: o.quantity_remaining })}
      </p>
      {o.per_buyer_limit ? <p>{t('perBuyerLimit', { count: o.per_buyer_limit })}</p> : null}
      {o.status !== 'active' ? <p>{t('notOnSale')}</p> : null}
    </>
  );
}
