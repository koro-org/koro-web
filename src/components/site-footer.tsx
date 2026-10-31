import { getTranslations } from 'next-intl/server';

import { PRODUCTS_PATH } from '@/features/products/view';
import { Link } from '@/i18n/navigation';

/** Bütün sayfaların altbilgisi (stilsiz; tasarımla genişler). Ürünlerimiz bağlantısı (Q-38) her sayfada. */
export async function SiteFooter() {
  const t = await getTranslations('footer');
  return (
    <footer>
      <nav aria-label={t('label')}>
        <ul>
          <li>
            <Link href={PRODUCTS_PATH}>{t('products')}</Link>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
