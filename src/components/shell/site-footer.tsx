import { getTranslations } from 'next-intl/server';

import { DISCLOSURE_PATH } from '@/features/disclosure/view';
import { LEGAL_PATHS, type LegalKind } from '@/features/legal/paths';
import { PRODUCTS_PATH } from '@/features/products/view';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * "Kaynaklar": toplanan etkinliklerin nereden geldiği, kaldırma isteği, sahiplenme, KoroBot (07 §6.2, Ç-15). Sayfa
 * WEB-092 ile `/bot`; WEB-092 main'e girince `/kaynaklar`'a taşınır ve `/bot` oraya yönlenir (WEB-094 notu).
 */
export const RESOURCES_PATH = '/bot';

const LINK_CLASS =
  'inline-flex min-h-11 items-center text-sm text-muted-foreground no-underline underline-offset-2 hover:text-foreground hover:underline';

const LEGAL_KINDS: readonly LegalKind[] = ['privacy_notice', 'terms_of_use'];

/**
 * Altbilgi (07 §3.1, §3.2; WEB-094). `full` (ana site ve öğrenci alanı): Kaynaklar, Ürünlerimiz (Q-38), hukuki
 * metinler (WEB-073) ve güvenlik açığı bildirimi (WEB-079). `legal` (giriş/kayıt ve e-posta kabuğu): yalnız hukuki
 * metinler. Tanıtım ve uzun açıklama yalnız buradaki sayfalarda; altbilgide paragraf yok. Panel kabuklarında
 * altbilgi yok (07 §2.4).
 */
export async function SiteFooter({ variant = 'full' }: { variant?: 'full' | 'legal' } = {}) {
  const [t, legal] = await Promise.all([getTranslations('footer'), getTranslations('legal')]);
  const links = [
    ...(variant === 'full'
      ? [
          { href: RESOURCES_PATH, label: t('resources') },
          { href: PRODUCTS_PATH, label: t('products') },
        ]
      : []),
    ...LEGAL_KINDS.map((kind) => ({ href: LEGAL_PATHS[kind], label: legal(`${kind}.title`) })),
    ...(variant === 'full' ? [{ href: DISCLOSURE_PATH, label: t('security') }] : []),
  ];
  return (
    <footer className={cn(variant === 'full' ? 'mt-16 border-t bg-card' : 'mt-8')}>
      <nav
        aria-label={t('label')}
        className={cn(
          'mx-auto max-w-6xl px-4',
          variant === 'full' ? 'py-8' : 'flex justify-center py-4',
        )}
      >
        <ul
          className={cn(
            'm-0 flex list-none flex-wrap p-0',
            variant === 'full' ? 'gap-x-6 gap-y-1' : 'justify-center gap-x-5',
          )}
        >
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className={LINK_CLASS}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
