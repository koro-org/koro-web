import { ExternalLinkIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { HukukiBasi, MetinBolumu, MetinDuzen } from '@/features/legal/components/metin-duzen';

import type { ProductsView } from '../view';

/**
 * Ürünlerimiz (Q-38, rapor §2 "Çatı Firma ve Platform Yapısı"; görünüm koro-design S1 B29 `adim=urunler`, WEB-112):
 * hukuki menü altında kardeş ürün Koala'nın bölümü (içindekiler yok, prototip). Koala adresi ayarlanmamışsa bağlantı
 * çizilmez (03 B29, Yusuf'un kararı); çatı firma unvanı ayarlıysa açıklamanın altında. Dış bağlantı yeni sekmede,
 * `noopener noreferrer` (yönlendiren adres ve pencere erişimi karşı siteye gitmez).
 */
export async function ProductsPage({ view }: { view: ProductsView }) {
  const t = await getTranslations('products');
  return (
    <main id="main" className="pb-14">
      <HukukiBasi current="products" />
      <MetinDuzen toc={[]}>
        <MetinBolumu id="urun-koala" title={t('koala.title')}>
          <p>{t('koala.body')}</p>
          {view.parentCompanyName ? (
            <p>{t('parentCompany', { name: view.parentCompanyName })}</p>
          ) : null}
          {view.koalaUrl ? (
            <p className="mt-2">
              <a
                href={view.koalaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ size: 'sm' })}
              >
                {t('koala.link')}
                <ExternalLinkIcon aria-hidden="true" className="size-4" />
                <span className="sr-only"> {t('koala.external')}</span>
              </a>
            </p>
          ) : null}
        </MetinBolumu>
      </MetinDuzen>
    </main>
  );
}
