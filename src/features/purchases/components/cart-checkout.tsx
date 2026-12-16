'use client';

import { TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useFormContext, useFormState, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm, fieldErrorKey, fieldId } from '@/components/forms/api-form';
import { SelectField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { BosDurum } from '@/components/koro/bos-durum';
import { PanelBaslik, YalinKart } from '@/components/koro/panel/panel-p2';
import {
  BolumBasligi,
  HataKutusu,
  ikincilClassName,
  panelKartClassName,
} from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { Link } from '@/i18n/navigation';
import { createOrder } from '@/lib/api/generated/endpoints/orders/orders';
import type { OrderDTO } from '@/lib/api/generated/model';
import { CreateOrderBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { ApiError, okData } from '@/lib/api/http';
import { problemOutcome } from '@/lib/forms/problem-fields';
import { useApiForm, useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatMoney, formatRateBp } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import {
  CART_QUANTITY_MAX,
  CART_QUANTITY_MIN,
  type CartLine,
  cartOrderLinesSchema,
  toOrderLineInputs,
} from '../cart/model';
import { cartQuoteRequest, type QuotedLine, quotedLines, useCartQuote } from '../cart/quote';
import { cartStore, useCart } from '../cart/store';
import { LineAmountItems } from './amounts';
import { CartQuoteSection } from './cart-quote';
import { PlacedOrders } from './placed-orders';

/**
 * Sepetten sipariş (WEB-023; Q-25/Q-28, BE-131): sepetin bütün satırları **tek** `createOrder` isteğiyle, şirketin
 * doğrulanmış fatura bilgisine (alıcı tarafı) gider. Go fiyatı, KDV'yi, tevkifatı, komisyonu yürürlükteki politikadan
 * hesaplar, stoğu bütün satırlar için atomik ayırır (biri reddedilirse hiçbiri yerleşmez) ve kalemleri para modeline
 * göre siparişlere böler (`PlacedOrders`).
 *
 * Para önlemleri:
 * - **Tarayıcıda hesap yok.** Sepet değişince (adet, kalem, fatura bilgisi) Go'dan önizleme istenir (`useCartQuote`,
 *   BE-136 `quoteOrder`: aynı gövde, `createOrder`'ın kod yolu, yazma yok; WEB-025): model başına taslak sipariş
 *   kartları, toplamlar ve satırın tutarları yanıttandır, satırın teklif özeti (satıcı, birim fiyat, KDV oranı) da
 *   (satır başına `getOffering` yok). Önizleme kesin değildir (stok ve fiyat sipariş anında kesinleşir); kesin tutar
 *   `createOrder` yanıtının siparişlerinde (`PlacedOrders`). Önizlemenin kalem reddi (`errors[].location`) aynı satırda.
 * - **Tek `Idempotency-Key` sepet başına** (`useIdempotencyKeeper`: anahtar gövdeye bağlı). Sepet ve fatura bilgisi
 *   değişmeden yeniden deneme aynı anahtarı taşır (Go ilk yanıtı yeniden oynatır, çift sipariş olmaz); sepet değişince
 *   yeni anahtar. Başarıda anahtar ve sepet sıfırlanır. Anahtar sepetle birlikte sekme deposunda durur
 *   (`cartStore.idempotency`, WEB-028): sayfa yenilendikten sonra aynı sepetle yeniden deneme de aynı anahtarı taşır.
 * - **Sonucu bilinmeyen deneme:** yanıt alınamazsa (ağ hatası, 5xx) sipariş oluşmuş olabilir; uyarı sepeti
 *   değiştirmeden yeniden denemeyi (aynı anahtar) ya da siparişlere bakmayı söyler.
 * - Gönderim sürerken sepet düzenlenemez (gönderilenle ekrandaki ayrışmasın).
 * - Satır reddi (BE-131): `errors[].location = body.lines[<i>].offering_id` → o satırın hatası (`ApiForm`, etiket
 *   `lines.<i>`); hata özetindeki bağlantı satırın adet girdisine gider. Sepet değişince eski ret silinir. Reddedilen
 *   bütün kalemler birlikte gelir (BE-139); her satırın metni kendi kodundan (`errors[i].code`, BE-140; alıcı metni
 *   WEB-026), kodsuz girdide problemin `code`'undan (`problemOutcome`).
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
  userId,
  parties,
}: {
  orgId: string;
  /** Oturumdaki kullanıcı (sepetin sahibi; `OrgContext.userId`). */
  userId: string;
  /** Şirketin doğrulanmış alıcı fatura bilgileri (ipucu; Go `orders.buyer_party_required` ile yine denetler). */
  parties: readonly BuyerPartyOption[];
}) {
  const t = useTranslations('purchases.cart');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper(cartStore.idempotency({ orgId, userId }));
  const { cart, setQuantity, remove, clear } = useCart({ orgId, userId });
  const [placed, setPlaced] = useState<OrderDTO[]>();
  const [uncertain, setUncertain] = useState(false);
  const paths = orgPanelPaths('company', orgId);
  const form = useApiForm(schema, {
    buyer_party_id: parties.length === 1 ? parties[0]!.partyId : '',
    lines: [],
  });
  const lines = useMemo(() => toOrderLineInputs(cart), [cart]);
  const partyId = useWatch({ control: form.control, name: 'buyer_party_id' });
  const request = useMemo(() => cartQuoteRequest(cart, partyId), [cart, partyId]);
  const quote = useCartQuote(orgId, request);
  const { has, audience } = useKeyTranslator();

  // Formun `lines` değeri sepetin kendisidir; sepet değişince eski doğrulama/ret hataları geçersizdir.
  useEffect(() => {
    form.setValue('lines', lines);
    form.clearErrors('lines');
    form.clearErrors('root.server');
  }, [form, lines]);

  if (placed) return <PlacedOrders orgId={orgId} orders={placed} />;

  // Önizlemenin reddi: satırın konumu (`body.lines[i].offering_id`) o satıra, gerisi önizleme bölümüne (sipariş formuyla
  // aynı eşleme, `problemOutcome`). Reddedilen her kalem aynı anda işaretlenir (BE-139), metni girdinin kendi kodundan
  // (`errors[i].code`, BE-140), yoksa problemin kodundan. Ret gönderimi engellemez (Go yine denetler); düğmenin yanında
  // neden yazar.
  const outcome =
    quote.error === undefined
      ? undefined
      : problemOutcome(
          quote.error,
          cart.lines.map((_, i) => `lines.${i}`),
          has,
          audience,
        );
  const refused = new Map(outcome?.fieldIssues.map((issue) => [issue.field, issue.messageKey]));
  const amounts = quote.orders ? quotedLines(quote.orders) : undefined;
  const noParty = parties.length === 0;

  const labels = {
    ...(Object.fromEntries(
      cart.lines.map((line, i) => [`lines.${i}`, t('lineLabel', { title: line.title })]),
    ) as Record<`lines.${number}`, string>),
    buyer_party_id: t('party'),
  };
  return (
    <>
      <PanelBaslik>{t('title')}</PanelBaslik>
      {uncertain ? (
        <YalinKart>
          <HataKutusu
            role="status"
            icon={TriangleAlertIcon}
            title={t('unknownOutcome.title')}
            body={t('unknownOutcome.body')}
            action={
              <Link
                href={paths.company.orders}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('allOrders')}
              </Link>
            }
          />
        </YalinKart>
      ) : null}
      {cart.lines.length === 0 ? (
        <BosDurum
          kind="start"
          title={t('empty')}
          description={t('emptyBody')}
          action={
            <Link
              href={paths.offerings}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('catalogLink')}
            </Link>
          }
        />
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
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <div className="flex min-w-0 flex-col gap-6">
              <section aria-labelledby="cart-party" className="flex flex-col gap-3">
                <BolumBasligi id="cart-party">{t('partyTitle')}</BolumBasligi>
                {noParty ? (
                  <>
                    <p className="m-0">{t('noParty')}</p>
                    <p className="m-0">
                      <Link href={paths.legalParties} className={buttonVariants({ size: 'sm' })}>
                        {t('partiesLink')}
                      </Link>
                    </p>
                  </>
                ) : (
                  <SelectField
                    name="buyer_party_id"
                    empty={t('chooseParty')}
                    options={parties.map((p) => ({ value: p.partyId, label: p.title }))}
                    required
                  />
                )}
              </section>
              <section aria-labelledby="cart-lines" className="flex flex-col gap-3">
                <BolumBasligi id="cart-lines">{t('linesTitle')}</BolumBasligi>
                <ol className="m-0 flex list-none flex-col p-0 ring-1 ring-border ring-inset rounded-2xl divide-y">
                  {cart.lines.map((line, i) => (
                    <li key={line.offeringId} className="px-5 py-4">
                      <CartLineItem
                        orgId={orgId}
                        index={i}
                        line={line}
                        summary={quote.summaries.get(line.offeringId)}
                        amounts={amounts?.get(line.offeringId)}
                        refusedKey={refused.get(`lines.${i}`)}
                        onQuantity={(quantity) => setQuantity(line.offeringId, quantity)}
                        onRemove={() => remove(line.offeringId)}
                      />
                    </li>
                  ))}
                </ol>
              </section>
            </div>
            <aside
              aria-label={t('summaryLabel')}
              className={cn(panelKartClassName, 'flex flex-col gap-4 lg:sticky lg:top-20')}
            >
              <CartQuoteSection
                quote={quote}
                idle={'idle' in request ? request.idle : undefined}
                formMessageKey={outcome?.formMessageKey}
                refusedLines={refused.size}
              />
              <div className="flex flex-wrap items-center gap-3">
                {noParty ? (
                  <button
                    type="button"
                    disabled
                    aria-describedby="cart-submit-reason"
                    className={buttonVariants({ size: 'sm' })}
                  >
                    {t('submit')}
                  </button>
                ) : (
                  <SubmitButton>{t('submit')}</SubmitButton>
                )}
                {noParty || refused.size > 0 ? (
                  <p id="cart-submit-reason" className={cn(ikincilClassName, 'basis-full')}>
                    {noParty ? t('submitReason.noParty') : t('submitReason.refused')}
                  </p>
                ) : null}
              </div>
            </aside>
          </div>
        </ApiForm>
      )}
    </>
  );
}

/**
 * Sepet satırı: teklif (bağlantı), önizlemeden teklif özeti (satıcı; tutarlar gelmediyse birim fiyat + KDV oranı) ve
 * ekrandaki sepetin kalem tutarları, adet girdisi, çıkarma. Satırın hatası (sipariş reddi ya da adet doğrulaması)
 * formun `lines.<i>` alanından, yoksa önizlemenin aynı satırdaki reddinden okunur; girdinin kimliği hata özetinin
 * bağlantısıyla aynı.
 */
function CartLineItem({
  orgId,
  index,
  line,
  summary,
  amounts,
  refusedKey,
  onQuantity,
  onRemove,
}: {
  orgId: string;
  index: number;
  line: CartLine;
  /** Son önizlemenin bu teklif için özeti (adetten bağımsız alanlar okunur). */
  summary?: QuotedLine;
  /** Ekrandaki sepetin önizlemesinde bu kalem (tutarlar). */
  amounts?: QuotedLine;
  /** Önizlemenin bu satırdaki reddi (çeviri anahtarı). */
  refusedKey?: string;
  onQuantity: (quantity: string) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('purchases.cart');
  const tCatalog = useTranslations('purchases.catalog');
  const { tk } = useKeyTranslator();
  const { control } = useFormContext();
  const name = `lines.${index}`;
  const { errors, isSubmitting } = useFormState({ control });
  const errorKey = fieldErrorKey(errors, name) ?? refusedKey;
  const inputId = fieldId(FORM_ID, name);
  const titleId = `${inputId}-title`;
  const errorId = `${inputId}-error`;
  const paths = orgPanelPaths('company', orgId);
  return (
    <article
      aria-labelledby={titleId}
      className="grid items-start gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 id={titleId} className="m-0 text-[15px] leading-[22px] font-semibold">
          <Link
            href={paths.offering(line.offeringId)}
            className="text-foreground no-underline hover:underline"
          >
            {line.title}
          </Link>
        </h3>
        {summary ? (
          <p className={ikincilClassName}>{t('seller', { name: summary.line.seller.name })}</p>
        ) : null}
        {amounts ? (
          <dl className="m-0 mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 panel-govde-kucuk [&_dd]:m-0 [&_dd]:tabular-nums [&_dt]:text-muted-foreground">
            <LineAmountItems line={amounts.line} currency={amounts.currency} />
          </dl>
        ) : summary ? (
          <p className={ikincilClassName}>
            {tCatalog('unitPrice', {
              price: formatMoney(summary.line.unit_price_amount, summary.currency),
              vat: formatRateBp(summary.line.vat_rate_bp),
            })}
          </p>
        ) : null}
        {errorKey ? (
          <p
            id={errorId}
            className="m-0 mt-1 inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs leading-4 font-semibold text-destructive ring-1 ring-destructive ring-inset"
          >
            <TriangleAlertIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {tk(errorKey)}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="panel-govde-kucuk font-medium">
            {t('quantity')}
          </label>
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
            {...(errorKey ? { 'aria-describedby': errorId } : {})}
            className={cn(fieldClasses.control, 'w-24 rounded-[10px]')}
          />
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-disabled={isSubmitting || undefined}
          disabled={isSubmitting}
          aria-describedby={titleId}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {t('remove')}
        </button>
      </div>
    </article>
  );
}
