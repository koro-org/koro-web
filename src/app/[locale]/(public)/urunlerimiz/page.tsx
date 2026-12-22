import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { wholePage } from '@/components/shell/whole-page';
import { ProductsPage } from '@/features/products/components/products-page';
import { PRODUCTS_PATH, productsView } from '@/features/products/view';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // env (site adresi) istek anında; build'de çalışma zamanı env'i yok
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: PRODUCTS_PATH,
    locale,
    title: t('products.title'),
    description: t('products.description'),
    siteName: t('common.appName'),
  });
}

/**
 * Ürünlerimiz (WEB-045, Q-38). Koala adresi ve çatı firma unvanı ortamdan: `connection()` ile istek anında okunur
 * (prerender'da `serverEnv()` çağrılmaz; imaj derlemesinde çalışma zamanı env'i yok — tek imaj, çok ortam).
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  await connection();
  return <ProductsPage view={productsView(serverEnv())} />;
}

export default wholePage(Page);
