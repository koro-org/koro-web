import type { ServerEnv } from '@/lib/env';

/** Ürünlerimiz sayfasının yolu (dil öneksiz; WEB-045, Q-38). */
export const PRODUCTS_PATH = '/urunlerimiz';

export type ProductsView = {
  /** Koala'nın adresi; ayarlanmamışsa `undefined` (bağlantı yerine "yakında" metni). */
  koalaUrl?: string;
  /** Çatı firmanın ticari unvanı; ayarlanmamışsa `undefined` (genel cümle). */
  parentCompanyName?: string;
};

/** Sayfanın ayardan gelen kısmı. Saf; env enjekte edilir (değerler `serverEnv()` şemasında doğrulanmış). */
export function productsView(
  env: Pick<ServerEnv, 'KORO_KOALA_URL' | 'KORO_PARENT_COMPANY_NAME'>,
): ProductsView {
  return {
    koalaUrl: env.KORO_KOALA_URL || undefined,
    parentCompanyName: env.KORO_PARENT_COMPANY_NAME || undefined,
  };
}
