import { getTranslations } from 'next-intl/server';

import { PRODUCTS_PATH } from '@/features/products/view';
import { Link } from '@/i18n/navigation';

/** Bütün sayfaların altbilgisi (sade; tasarımla genişler). Ürünlerimiz bağlantısı (Q-38) her sayfada. */
export async function SiteFooter() {
  const t = await getTranslations('footer');
  return (
    <footer className="mt-12 border-t bg-card">
      <nav aria-label={t('label')} className="mx-auto max-w-6xl px-4 py-6">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li>
            <Link
              href={PRODUCTS_PATH}
              className="inline-flex min-h-11 items-center text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {t('products')}
            </Link>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
