import { getTranslations } from 'next-intl/server';

import { BOT_PATH } from '@/features/bot/view';
import { DISCLOSURE_PATH } from '@/features/disclosure/view';
import { LEGAL_PATHS, type LegalKind } from '@/features/legal/paths';
import { PRODUCTS_PATH } from '@/features/products/view';
import { Link } from '@/i18n/navigation';

const LINK_CLASS =
  'inline-flex min-h-11 items-center text-muted-foreground underline-offset-2 hover:text-foreground hover:underline';

const LEGAL_KINDS: readonly LegalKind[] = ['privacy_notice', 'terms_of_use'];

/**
 * Bütün sayfaların altbilgisi (sade; tasarımla genişler). Ürünlerimiz bağlantısı (Q-38) ve herkese açık hukuki metinler
 * (WEB-073), güvenlik açığı bildirimi (WEB-079) ve KoroBot bilgi sayfası (WEB-092) her sayfada.
 */
export async function SiteFooter() {
  const [t, legal] = await Promise.all([getTranslations('footer'), getTranslations('legal')]);
  return (
    <footer className="mt-12 border-t bg-card">
      <nav aria-label={t('label')} className="mx-auto max-w-6xl px-4 py-6">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li>
            <Link href={PRODUCTS_PATH} className={LINK_CLASS}>
              {t('products')}
            </Link>
          </li>
          {LEGAL_KINDS.map((kind) => (
            <li key={kind}>
              <Link href={LEGAL_PATHS[kind]} className={LINK_CLASS}>
                {legal(`${kind}.title`)}
              </Link>
            </li>
          ))}
          <li>
            <Link href={DISCLOSURE_PATH} className={LINK_CLASS}>
              {t('security')}
            </Link>
          </li>
          <li>
            <Link href={BOT_PATH} className={LINK_CLASS}>
              {t('bot')}
            </Link>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
