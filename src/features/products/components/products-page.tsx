import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';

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
      <p className="text-lg text-muted-foreground">
        {view.parentCompanyName
          ? t('parentCompany', { name: view.parentCompanyName })
          : t('description')}
      </p>
      <SectionCard aria-labelledby="product-koro">
        <h2 id="product-koro">{t('koro.title')}</h2>
        <p>{t('koro.body')}</p>
        <Badge variant="success">{t('koro.current')}</Badge>
      </SectionCard>
      <SectionCard aria-labelledby="product-koala">
        <h2 id="product-koala">{t('koala.title')}</h2>
        <p>{t('koala.body')}</p>
        {view.koalaUrl ? (
          <p>
            <a
              href={view.koalaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('koala.link')} <span className="text-muted-foreground">{t('koala.external')}</span>
            </a>
          </p>
        ) : (
          <Badge variant="outline">{t('koala.soon')}</Badge>
        )}
      </SectionCard>
    </main>
  );
}
