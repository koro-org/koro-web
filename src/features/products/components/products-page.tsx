import { getTranslations } from 'next-intl/server';

import type { ProductsView } from '../view';

/**
 * Ürünlerimiz (Q-38, rapor §2 "Çatı Firma ve Platform Yapısı"): Koro ve Koala'nın kısa tanıtımı + Koala'ya dış
 * bağlantı. Dış bağlantı `noopener noreferrer` (yönlendiren adres ve pencere erişimi karşı siteye gitmez).
 */
export async function ProductsPage({ view }: { view: ProductsView }) {
  const t = await getTranslations('products');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>
        {view.parentCompanyName
          ? t('parentCompany', { name: view.parentCompanyName })
          : t('description')}
      </p>
      <section aria-labelledby="product-koro">
        <h2 id="product-koro">{t('koro.title')}</h2>
        <p>{t('koro.body')}</p>
        <p>{t('koro.current')}</p>
      </section>
      <section aria-labelledby="product-koala">
        <h2 id="product-koala">{t('koala.title')}</h2>
        <p>{t('koala.body')}</p>
        {view.koalaUrl ? (
          <p>
            <a href={view.koalaUrl} target="_blank" rel="noopener noreferrer">
              {t('koala.link')} <span>{t('koala.external')}</span>
            </a>
          </p>
        ) : (
          <p>{t('koala.soon')}</p>
        )}
      </section>
    </main>
  );
}
