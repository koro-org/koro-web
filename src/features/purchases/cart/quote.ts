'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { quoteOrder } from '@/lib/api/generated/endpoints/orders/orders';
import type {
  CreateOrderInputBody,
  OrderQuoteDTO,
  OrderQuoteLineDTO,
  QuoteOrderOutputBody,
} from '@/lib/api/generated/model';
import { QuoteOrderBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';

import type { Cart } from './model';
import { cartOrderLinesSchema, toOrderLineInputs } from './order-schema';

/**
 * Sepetin fiyat önizlemesi (WEB-025; BE-136 `quoteOrder`): sepetin kendisi (`createOrder` ile aynı gövde) Go'ya gider,
 * Go `createOrder`'ın kod yoluyla model başına taslak siparişleri, toplamları ve kalem tutarlarını döndürür; hiçbir şey
 * yazmaz, stok ayırmaz. **Tarayıcıda hesap yok:** gösterilen her tutar yanıtın alanıdır.
 *
 * - **Gereksiz çağrı yok** (oran sınıfı `search`, 60/dk/aktör): istek yalnız sepet ve fatura bilgisi geçerliyken
 *   (`cartQuoteRequest`), son değişiklikten `QUOTE_DELAY_MS` sonra gider; araya giren değişiklik bekleyen isteği iptal
 *   eder (zamanlayıcı + `AbortController`). Yanıtı alınmış (başarılı ya da reddedilmiş) gövde yeniden istenmez; yalnız
 *   "Tekrar dene" yeniden ister.
 * - **Önizleme sepetle ayrışmaz:** taslak siparişler ve kalem tutarları yalnız ekrandaki sepetin (aynı gövde)
 *   yanıtıysa döner; sepet değişince yeni yanıt gelene dek tutar gösterilmez. Teklif özeti (başlık, satıcı, birim fiyat,
 *   KDV oranı: adetten bağımsız) son başarılı yanıttan satırda kalır.
 * - Yanıt yalnız bileşen belleğinde (Orval'ın ham fonksiyonu, `NO_STORE`; TanStack önbelleği yok).
 * - Ret `createOrder`'ınkidir (`errors[].location = body.lines[i].offering_id`); satıra dağıtım bileşende
 *   (`problemOutcome`, sipariş formuyla aynı eşleme).
 */
export const QUOTE_DELAY_MS = 800;

/** Önizleme istenmeyen sepet: boş, fatura bilgisi seçilmemiş ya da geçersiz adet. */
export type QuoteIdle = 'empty' | 'party' | 'quantity';

export type QuoteRequest = { body: CreateOrderInputBody } | { idle: QuoteIdle };

/** Sepetin önizleme gövdesi: sözleşmenin şemasından geçmeyen sepet istek göndermez. */
export function cartQuoteRequest(cart: Cart, partyId: string): QuoteRequest {
  if (cart.lines.length === 0) return { idle: 'empty' };
  const party = QuoteOrderBody.shape.buyer_party_id.safeParse(partyId);
  if (!party.success) return { idle: 'party' };
  const lines = cartOrderLinesSchema.safeParse(toOrderLineInputs(cart));
  if (!lines.success) return { idle: 'quantity' };
  return { body: { buyer_party_id: party.data, lines: lines.data } };
}

/** Kalemin önizlemesi ve siparişinin para birimi. */
export type QuotedLine = { line: OrderQuoteLineDTO; currency: string };

/** Önizlemenin kalemleri, teklif kimliğiyle (sepette teklif başına tek satır). */
export function quotedLines(orders: readonly OrderQuoteDTO[]): ReadonlyMap<string, QuotedLine> {
  return new Map(
    orders.flatMap((o) =>
      o.lines.map((line) => [line.offering_id, { line, currency: o.currency }] as const),
    ),
  );
}

type Settled =
  | { key: string; preview: QuoteOrderOutputBody; error?: undefined }
  | { key: string; preview?: undefined; error: unknown };

export type CartQuote = {
  /** Ekrandaki sepetin taslakları ve para birimi başına toplamları aynı yanıttan gelir. */
  preview?: QuoteOrderOutputBody;
  /** Ekrandaki sepetin önizleme hatası (Go reddi, oran sınırı, ağ). */
  error?: unknown;
  /** Önizleme bekleniyor (zamanlayıcı ya da istek sürüyor). */
  pending: boolean;
  /** Son başarılı önizlemenin kalemleri: satırın teklif özeti (tutar değil). */
  summaries: ReadonlyMap<string, QuotedLine>;
  retry(): void;
};

export function useCartQuote(orgId: string, request: QuoteRequest): CartQuote {
  const key = 'body' in request ? JSON.stringify(request.body) : undefined;
  const [settled, setSettled] = useState<Settled>();
  const [last, setLast] = useState<readonly OrderQuoteDTO[]>([]);
  const [attempt, setAttempt] = useState(0);
  /** Yanıtı alınmış son gövde: aynı gövde yeniden istenmez. */
  const answered = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!key || answered.current === key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const body = JSON.parse(key) as CreateOrderInputBody;
      quoteOrder(orgId, body, { ...NO_STORE, signal: controller.signal }).then(
        (response) => {
          if (controller.signal.aborted) return;
          answered.current = key;
          try {
            const preview = okData(response);
            if (!preview.orders.length) throw new Error('Empty order preview');
            setSettled({ key, preview });
            setLast(preview.orders);
          } catch (error) {
            setSettled({ key, error });
          }
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          answered.current = key;
          setSettled({ key, error });
        },
      );
    }, QUOTE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [orgId, key, attempt]);

  const retry = useCallback(() => {
    answered.current = undefined;
    setSettled(undefined);
    setAttempt((n) => n + 1);
  }, []);
  const summaries = useMemo(() => quotedLines(last), [last]);
  const current = key !== undefined && settled?.key === key ? settled : undefined;
  return {
    preview: current?.preview,
    error: current?.error,
    pending: key !== undefined && !current,
    summaries,
    retry,
  };
}
